// @ts-nocheck
import { syncStatus } from './utils/syncStatus';
// src/App.tsx
// Force rebuild hash to bypass cache
console.log("CACHE_BUSTER_V21_V78_SYNC_CONSISTENCY");
import { getLocalDateISO } from './utils/localDate';
import { lazy, Suspense, useState, useEffect, useRef, useMemo } from 'react';
import { initializeDBAsync, saveDB, getWeekKey, createWeeklyMissionIfMissing, isYouthOrTeenDepartment, personInDepartment, generateUUID, getUserAllowedDepartments, canUserSelectDepartment, getDepartmentTheme, getVisibleDepartments, hashPassword, getSyncQueue, getOwnSyncQueue, getPendingSyncQueue, getSendableQueue, acknowledgeSyncQueue, markSyncQueueInFlight, markSyncQueueRejected, needsServerRow, resolveSyncConflicts, settleSyncConflict } from './services/db';
import { apiGetData, apiGetVersionInfo, apiPullChanges, apiPushPatches, apiGetAttendanceIndicators, apiLogout, apiSubscribeToChanges, apiSwitchDepartment } from './services/api';
import { persistPreUpdateCheckpoint } from './services/versionSync';
import { enqueueDatabaseChanges, rebaseEdit, BATCH_BLOCKED } from './services/syncEngine';
import { compareReplicas, fullSnapshotReason, getReplicaMeta, replicaScopeKey, setReplicaMeta } from './services/replicaMeta';
import { generateTemporaryPassword, rememberTemporaryPassword } from './utils/temporaryPassword';
import { keepOrphans } from './services/localPersistence';
import { INDICATOR_REFRESH_MS, getOfficialIndicators, parseIndicatorPayload, restoreOfficialIndicators, setAttendancePending, storeOfficialIndicators } from './services/attendanceIndicators';
import { applyServerDelta, normalizeServerEntity, applyPendingSyncOverlay } from './services/serverDelta';
import {
  APP_VERSION,
  APP_VERSION_LABEL,
  DATA_GENERATION,
  SCHEMA_VERSION,
  activateCurrentDataGeneration,
  getOrCreateDeviceId,
  isCurrentDataGenerationActive,
  isVersionNewer,
  prepareCurrentDataGeneration,
} from './services/release';

// Chave de autenticacao da API (centralizada em api.ts)

import type { AppDatabase, UserSession, Person, AttendanceRecord, MonthlyGoal, PastoralLog, WeeklyMission, Message, ChurchEvent, ActivityLog } from './types';
import { LoginView } from './views/LoginView';
import { HeartHandshake, ClipboardCheck, ShieldCheck, Trophy as RankIcon, FileText as CareIcon } from 'lucide-react';
import { canReviewCalls, DepartmentRanking, CallOverview } from './portal/DepartmentFollowup';
import { SyncPanel, SyncContext } from './portal/SyncPanel';
import { CareReport } from './portal/CareReport';
import { AdminCenter, SimpleRadar, CareCenter } from './portal/AdminCare';
import { PORTAL_GROUPS, PortalHome95 } from './views/PortalHome95';
import { ChatWidget } from './components/ChatWidget';
import { weeklyBadge } from './portal/RadarSummary';
import { scheduleMobileNavigationWarmup } from './preloadAppViews';

const DashboardView = lazy(() => import('./views/DashboardView').then(module => ({ default: module.DashboardView })));
const DepartmentsView = lazy(() => import('./views/DepartmentsView').then(module => ({ default: module.DepartmentsView })));
const PeopleListView = lazy(() => import('./views/PeopleListView').then(module => ({ default: module.PeopleListView })));
const AttendanceView = lazy(() => import('./views/AttendanceView').then(module => ({ default: module.AttendanceView })));
const RadarView = lazy(() => import('./views/RadarView').then(module => ({ default: module.RadarView })));
const ReportsView = lazy(() => import('./views/ReportsView').then(module => ({ default: module.ReportsView })));
const AgendaView = lazy(() => import('./views/AgendaView').then(module => ({ default: module.AgendaView })));
const TutorialView = lazy(() => import('./views/TutorialView').then(module => ({ default: module.TutorialView })));
const BirthdaysView = lazy(() => import('./views/BirthdaysView').then(module => ({ default: module.BirthdaysView })));
const SettingsView = lazy(() => import('./views/SettingsView').then(module => ({ default: module.SettingsView })));
const SpecialMissionsView = lazy(() => import('./views/SpecialMissionsView').then(module => ({ default: module.SpecialMissionsView })));

// A cor confirma comunicação recente, não que toda a cópia local esteja íntegra.
const SyncIndicator = ({ status }: { status: ReturnType<typeof syncStatus> }) => {
  const getColor = () => status.color;
  const getTooltip = () => status.detail;
  return (
    <div className="mp95-sync-dot" title={getTooltip()} style={{
      position: 'fixed',
      top: '14px',
      right: '14px',
      zIndex: 9999,
      width: '14px',
      height: '14px',
      borderRadius: '50%',
      background: getColor(),
      boxShadow: `0 0 8px ${getColor()}`,
      transition: 'background 0.4s ease, box-shadow 0.4s ease',
      cursor: 'default'
    }} />
  );
};

// Executa antes da primeira leitura do banco local. A geração Supabase master
// ou fila pertencente às versões anteriores é descartado uma única vez.
prepareCurrentDataGeneration();

try {
  if (localStorage.getItem('pm_update_target_version') === APP_VERSION) {
    localStorage.removeItem('pm_update_target_version');
    sessionStorage.removeItem('pm_update_reload_target');
  }
} catch {}

// Marcador da limpeza automática de banco divergente. Quando este valor muda,
// todos os aparelhos JÁ ATIVADOS fazem UMA vez a reconciliação completa com o
// Supabase na próxima execução — sem depender do usuário clicar em "Forçar
// Download (Pull)". Para agendar uma nova limpeza futura, basta incrementar o
// valor abaixo e rebuildar/deployar.
const AUTO_RECONCILE_KEY = 'pm_auto_reconcile';
const AUTO_RECONCILE_VALUE = 'v7.7-force-reset-v1';

// Icons
import {
  LayoutDashboard,
  Network,
  Users,
  Calendar,
  AlertTriangle,
  Target,
  FileSpreadsheet,
  LogOut,
  Sparkles,
  MessageSquare,
  MessageCircle,
  BookOpen,
  CloudOff,
  RefreshCw,
  Cloud,
  Cake,
  Settings,
  Plus,
  BarChart3,
  Sun,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  MoreHorizontal
} from 'lucide-react';

// A v8 usa sessão individual no Supabase; nenhuma chave compartilhada fica no frontend.

// Normalização única do snapshot vindo da Supabase. Todas as telas consomem o
// mesmo AppDatabase; portanto, atualizar este estado atualiza Início, Dashboard,
// Membros, Agenda, Presença, Radar, Departamentos, Aniversários e Relatórios.
const parseDepartments = (value: any, fallbackDepartment?: string, fallbackRole?: string) => {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed;
    } catch {}
  }
  return fallbackDepartment ? [{ department: fallbackDepartment, role: fallbackRole }] : undefined;
};

const cloudPayloadToDatabase = (cloudData: any): AppDatabase => ({
  departments: (cloudData.departments || []).map((row: any) => normalizeServerEntity('departments', row)),
  people: (cloudData.people || []).map((row: any) => {
    const person = normalizeServerEntity('people', row);
    return { ...person, departments: person.departments || parseDepartments(row.departments, row.department, row.role) };
  }),
  attendances: (cloudData.attendances || []).map((row: any) => normalizeServerEntity('attendances', row)),
  goals: (cloudData.goals || []).map((row: any) => normalizeServerEntity('goals', row)),
  pastoralLogs: (cloudData.pastoralLogs || []).map((row: any) => normalizeServerEntity('pastoralLogs', row)),
  activityLogs: (cloudData.activityLogs || []).map((row: any) => normalizeServerEntity('activityLogs', row)),
  activityLogCount: typeof cloudData.activity_log_count === 'number'
    ? cloudData.activity_log_count
    : (cloudData.activityLogs || []).length,
  weeklyMissions: (cloudData.weeklyMissions || []).map((row: any) => normalizeServerEntity('weeklyMissions', row)),
  specialMissions: (cloudData.specialMissions || []).map((row: any) => normalizeServerEntity('specialMissions', row)),
  messageHistory: (cloudData.messageHistory || []).map((row: any) => normalizeServerEntity('messageHistory', row)),
  events: (cloudData.events || []).map((row: any) => normalizeServerEntity('events', row)),
});

/** Lido do armazenamento porque é a mesma fonte do token usado nas chamadas ao servidor. */
const currentScopeKey = (): string => {
  try { return replicaScopeKey(JSON.parse(localStorage.getItem('multiplica_plus_session') || 'null')); } catch { return ''; }
};

/** Troca de conta/departamento: nunca reaproveitar a cópia de outro acesso na tela. */
const emptyReplicaFor = (db: AppDatabase, personId?: string): AppDatabase => ({
  people: (db.people || []).filter(p => p.id === personId), departments: [], attendances: [], goals: [], pastoralLogs: [],
  activityLogs: [], weeklyMissions: [], specialMissions: [], messageHistory: [], events: [],
});

// ===== Helpers de auditoria — log automático de interações =====
// Campos de sincronização/rastreamento ignorados no diff (não representam ação real do usuário)
const AUDIT_VOLATILE_FIELDS = ['version', 'updatedAt', 'updatedBy', 'interactionCount', 'loginCount', 'timeOnlineSeconds', 'timeOnline', 'lastActive'];
const auditStripVolatile = (obj: any) => {
  if (!obj || typeof obj !== 'object') return obj;
  const out: any = {};
  Object.keys(obj).forEach(k => {
    if (AUDIT_VOLATILE_FIELDS.includes(k)) return;
    out[k] = obj[k];
  });
  return out;
};
function auditCountChanged<T extends { id?: string; month?: string }>(oldArr: T[] = [], newArr: T[] = [], pk: string = 'id'): number {
  const oldMap = new Map(oldArr.map((i: any) => [i[pk], JSON.stringify(auditStripVolatile(i))]));
  return newArr.filter((i: any) => {
    const key = i[pk];
    return !oldMap.has(key) || oldMap.get(key) !== JSON.stringify(auditStripVolatile(i));
  }).length;
}

export default function App() {
  const [db, setDb] = useState<AppDatabase | null>(null);
  // Uma geração já ativada contém um snapshot previamente confirmado da
  // Supabase. Ela pode abrir imediatamente, online ou offline, enquanto o
  // pull e a fila pendente são processados em segundo plano. Somente o
  // primeiro acesso absoluto à geração Supabase master permanece bloqueado até receber o
  // snapshot oficial.
  const [versionSyncReady, setVersionSyncReady] = useState<boolean>(() => isCurrentDataGenerationActive());
  const [versionNotice, setVersionNotice] = useState<{ kind: 'checking' | 'updating' | 'syncing' | 'ready' | 'warning'; text: string } | null>(
    isCurrentDataGenerationActive()
      ? null
      : navigator.onLine
        ? { kind: 'checking', text: 'Baixando o banco oficial do Supabase…' }
        : { kind: 'warning', text: `Primeiro acesso à ${APP_VERSION}: conecte este aparelho à internet.` }
  );
  const [session, setSession] = useState<UserSession | null>(() => {
    try {
      const saved = localStorage.getItem('multiplica_plus_session');
      if (!saved) return null;
      const parsed = JSON.parse(saved);
      // Sessões da 7.x não são reaproveitadas: a 8.0 exige token individual emitido pelo Supabase.
      if (!parsed?.sessionToken) {
        localStorage.removeItem('multiplica_plus_session');
        return null;
      }
      return parsed;
    } catch {
      localStorage.removeItem('multiplica_plus_session');
      return null;
    }
  });
  const [currentView, setCurrentView] = useState<string>('inicio');
  const [advancedRadar, setAdvancedRadar] = useState(false);
  const [lessons, setLessons] = useState<string[]>([]);
  const [compact, setCompact] = useState(false);
  const [responsibilities, setResponsibilities] = useState({});
  const [followups, setFollowups] = useState([]);
  const [targetDepartmentFilter, setTargetDepartmentFilter] = useState<string | undefined>(undefined);
  const [quickAddModal, setQuickAddModal] = useState<{ open: boolean; type: 'membro' | 'departamento' }>({ open: false, type: 'membro' });
  const [chatOpen, setChatOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [emulatedRole, setEmulatedRole] = useState<string | null>(null);
  const [emulatedDept, setEmulatedDept] = useState('Novo Alvorecer (Jovens)');
  const [theme, setTheme] = useState<string>(() => localStorage.getItem('theme') || 'light');
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);

  useEffect(() => {
    setResponsibilities({});
    setFollowups([]);
    setLessons([]);
    setAdvancedRadar(false);
    setTargetDepartmentFilter(undefined);
    setMobileMoreOpen(false);
    setCurrentView('inicio');
  }, [session?.code, session?.role, session?.department, emulatedRole, emulatedDept]);

  const handleToggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    localStorage.setItem('theme', next);
    if (next === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
  };

  const handleNavigate = (view: string, deptName?: string) => {
    if (!filteredMenuItems.some(item => item.id === view)) return;
    setAdvancedRadar(false);
    setMobileMoreOpen(false);
    setTargetDepartmentFilter(deptName);
    document.getElementById('main-content')?.scrollTo(0,0);
    window.scrollTo(0,0);
    setCurrentView(view);
  };
  

  const activeSession = session && emulatedRole
    ? { ...session, role: emulatedRole as any, department: emulatedDept }
    : session;

  // Calcula o badge uma vez por mudança real de pessoas/chamadas/permissões.
  // A troca de tela não percorre mais todo o histórico de presenças.
  const radarDay = getLocalDateISO();
  const radarCount = useMemo(
    () => weeklyBadge(db, activeSession, radarDay),
    [db?.people, db?.attendances, activeSession?.role, activeSession?.department, radarDay],
  );

  // Wrapper limpo: salva local + envia ao servidor
  const dbRef = useRef(db);
  useEffect(() => { dbRef.current = db; }, [db]);
  const pushInProgressRef = useRef(false);
  const lastPushTimeRef = useRef<number>(Date.now());
  const runPendingPushRef = useRef<() => Promise<void>>(async () => {});
  const pushRetryCountRef = useRef<Map<string, number>>(new Map());
  const fullRequestedRef = useRef(false);
  const indicatorsRetryAtRef = useRef(0);
  const activityFlushInProgressRef = useRef(false);
  const ACTIVITY_HEARTBEAT_KEY = 'pm_activity_heartbeat_v1';

  // ⚠️ SISTEMA DE SINCRONIZAÇÃO FINALIZADO v5.8.0 — Não alterar sem autorização do Pastor Wagner
  const updateDatabase = async (newDB: AppDatabase, isInteraction = true, skipPush = false, logAction?: string) => {
    if (!newDB) return;
    if (!isCurrentDataGenerationActive()) {
      console.warn('[Generation] Alteração bloqueada antes do primeiro snapshot oficial');
      return;
    }
    const oldDB = dbRef.current;
    // `db` é o estado que a tela exibia quando montou esta edição.
    newDB = rebaseEdit(db, newDB, oldDB);
    
    let dbToSave = newDB;
    // Auto increment interactionCount for logged in leader/multiplier
    if (session?.personId && isInteraction) {
      dbToSave = {
        ...newDB,
        people: newDB.people.map(p => {
          if (p.id === session.personId) {
            return {
              ...p,
              interactionCount: (p.interactionCount || 0) + 1,
              version: (p.version || 0) + 1,
              updatedAt: new Date().toISOString(),
              updatedBy: session.personId
            };
          }
          return p;
        })
      };
    }

    // Defesa: garante que specialMissions nunca seja perdido
    if (!dbToSave.specialMissions && oldDB?.specialMissions?.length) {
      dbToSave.specialMissions = oldDB.specialMissions;
    }

    // Auditoria: log automático de interações (todas as telas/perfis)
    // Gera um registro sempre que houver mudança real de dados por um usuário logado.
    if (session?.personId && isInteraction) {
      const explicitNewLogs = (dbToSave.activityLogs || []).filter(l => !(oldDB?.activityLogs || []).some(o => o.id === l.id));
      if (explicitNewLogs.length === 0) {
        const changedParts: { label: string; n: number }[] = [];
        const nPeople = auditCountChanged(oldDB?.people, dbToSave.people);
        if (nPeople > 0) changedParts.push({ label: nPeople === 1 ? 'membro' : 'membros', n: nPeople });
        const nAtt = auditCountChanged(oldDB?.attendances, dbToSave.attendances);
        if (nAtt > 0) changedParts.push({ label: nAtt === 1 ? 'presença' : 'presenças', n: nAtt });
        const nEvents = auditCountChanged(oldDB?.events, dbToSave.events);
        if (nEvents > 0) changedParts.push({ label: nEvents === 1 ? 'evento na agenda' : 'eventos na agenda', n: nEvents });
        const nMissions = auditCountChanged(oldDB?.weeklyMissions, dbToSave.weeklyMissions);
        if (nMissions > 0) changedParts.push({ label: 'missões semanais', n: nMissions });
        const nSpecial = auditCountChanged(oldDB?.specialMissions, dbToSave.specialMissions);
        if (nSpecial > 0) changedParts.push({ label: 'missões especiais', n: nSpecial });
        const nGoals = auditCountChanged(oldDB?.goals, dbToSave.goals, 'month');
        if (nGoals > 0) changedParts.push({ label: 'metas', n: nGoals });
        const nDepts = auditCountChanged(oldDB?.departments, dbToSave.departments);
        if (nDepts > 0) changedParts.push({ label: 'departamentos', n: nDepts });
        const nMsgs = auditCountChanged(oldDB?.messageHistory, dbToSave.messageHistory);
        if (nMsgs > 0) changedParts.push({ label: nMsgs === 1 ? 'mensagem' : 'mensagens', n: nMsgs });
        const nPastoral = auditCountChanged(oldDB?.pastoralLogs, dbToSave.pastoralLogs);
        if (nPastoral > 0) changedParts.push({ label: 'ações pastorais', n: nPastoral });

        const action = logAction || (changedParts.length > 0
          ? 'Atualizou dados no sistema (' + changedParts.map(c => `${c.n} ${c.label}`).join(', ') + ')'
          : '');

        if (action) {
          const logEntry: ActivityLog = {
            id: 'log-' + generateUUID(),
            recordedBy: session.personId,
            recordedByName: session.name,
            recordedByRole: session.role,
            action,
            details: action,
            timestamp: new Date().toISOString()
          };
          dbToSave = {
            ...dbToSave,
            activityLogs: [logEntry, ...(dbToSave.activityLogs || [])]
          };
        }
      }
    }
    // UX 8.1.1 — resposta realmente imediata.
    // Atualizamos o React e a referência síncrona agora, para o modal/lista responder
    // no mesmo clique. As tarefas pesadas (JSON.stringify do banco inteiro + diff da
    // Outbox) ficam para o próximo macrotask, permitindo o navegador pintar primeiro.
    if (!skipPush && dbToSave.attendances !== oldDB?.attendances) setAttendancePending(true);
    setDb(dbToSave);
    dbRef.current = dbToSave;

    const persistAndQueue = async () => {
      try {
        // ═══ MODO OFFLINE TIPO WHATSAPP ═══
        // Sempre enfileira para push, independente de conexão. A Outbox persiste
        // no localStorage e só remove a operação depois do ACK do Supabase.
        const shouldQueue = !skipPush;
        const queuedCount = shouldQueue ? enqueueDatabaseChanges(oldDB, dbToSave) : 0;

        if (queuedCount === BATCH_BLOCKED) {
          // Nada foi para a fila. Manter a tela alterada criaria um aparelho
          // diferente dos outros, sem pendência visível.
          if (dbRef.current === dbToSave && oldDB) {
            setDb(oldDB);
            dbRef.current = oldDB;
          } else {
            fullRequestedRef.current = true;
          }
          setAttendancePending(getOwnSyncQueue().some(q => q.type === 'attendances'));
          alert('Alteração NÃO salva: ela mudaria muitos cadastros de uma vez e a trava de segurança a bloqueou. Nada foi enviado ao banco.');
          return;
        }

        // Um pull pode ter terminado entre o clique e este ponto. Grava sempre o
        // estado mais novo, com a edição reaplicada, para não persistir dados
        // antigos junto com uma revisão nova.
        if (dbRef.current !== dbToSave && queuedCount > 0 && dbRef.current) {
          const latest = applyPendingSyncOverlay(dbRef.current);
          setDb(latest);
          dbRef.current = latest;
        }

        // A Outbox entra primeiro (síncrona e pequena). O snapshot grande vai
        // para IndexedDB em seguida. Se o app fechar durante a gravação, a
        // operação de negócio já está preservada para replay no próximo acesso.
        await saveDB(dbRef.current || dbToSave);

        if (queuedCount > 0) {
          refreshPendingFlag();

          void runPendingPushRef.current().then(() => {
            lastPushTimeRef.current = Date.now();
          }).catch((error) => {
            console.warn('[Optimistic UI 8.1.1] Push em segundo plano falhou; operação preservada na Outbox:', error);
          });
        }
      } catch (error) {
        console.error('[Optimistic UI 8.1.1] Falha ao persistir/enfileirar; estado React mantido para retry:', error);
        try {
          localStorage.setItem('pm_pending_sync', 'true');
          setHasPendingSync(true);
        } catch {}
      }
    };

    // setTimeout(0), e não Promise/microtask: microtasks ainda rodam antes da pintura.
    // O macrotask permite que o clique/fechamento do modal apareça imediatamente.
    // A Promise resolve somente DEPOIS de saveDB + Outbox local; assim rotinas que
    // precisam confirmar persistência (ex.: heartbeat) podem aguardar com segurança.
    await new Promise<void>((resolve) => {
      window.setTimeout(() => {
        void persistAndQueue().finally(resolve);
      }, 0);
    });
  };

  // Atividade online: o heartbeat de 30s é persistido em uma chave pequena e
  // NÃO reconstrói/salva o banco inteiro. A cada 5 minutos consolidamos uma única
  // alteração da pessoa, gerando somente uma versão e uma operação na Outbox.
  useEffect(() => {
    if (!session?.personId || !versionSyncReady || !isCurrentDataGenerationActive()) return;

    type ActivityHeartbeat = {
      personId: string;
      accumulatedSeconds: number;
      lastActive: string;
      lastFlushAt: number;
    };

    const readHeartbeat = (): ActivityHeartbeat => {
      try {
        const parsed = JSON.parse(localStorage.getItem(ACTIVITY_HEARTBEAT_KEY) || '{}');
        if (parsed?.personId === session.personId) {
          return {
            personId: session.personId,
            accumulatedSeconds: Math.max(0, Number(parsed.accumulatedSeconds || 0)),
            lastActive: String(parsed.lastActive || ''),
            lastFlushAt: Math.max(0, Number(parsed.lastFlushAt || 0)),
          };
        }
      } catch {}
      return { personId: session.personId, accumulatedSeconds: 0, lastActive: '', lastFlushAt: Date.now() };
    };

    const writeHeartbeat = (heartbeat: ActivityHeartbeat) => {
      try { localStorage.setItem(ACTIVITY_HEARTBEAT_KEY, JSON.stringify(heartbeat)); } catch {}
    };

    const flushHeartbeat = async (force = false) => {
      if (activityFlushInProgressRef.current) return;
      const currentDBState = dbRef.current;
      if (!currentDBState) return;

      const heartbeat = readHeartbeat();
      if (heartbeat.accumulatedSeconds <= 0) return;
      if (!force && Date.now() - heartbeat.lastFlushAt < 300000) return;

      const currentPerson = currentDBState.people.find(p => p.id === session.personId);
      if (!currentPerson) return;

      activityFlushInProgressRef.current = true;
      try {
        const nowIso = heartbeat.lastActive || new Date().toISOString();
        const updatedPeople = currentDBState.people.map(p => p.id === session.personId
          ? {
              ...p,
              timeOnlineSeconds: (p.timeOnlineSeconds || 0) + heartbeat.accumulatedSeconds,
              lastActive: nowIso,
              version: (p.version || 0) + 1,
              updatedAt: nowIso,
              updatedBy: session.personId
            }
          : p
        );

        // Enfileira/persiste uma única alteração consolidada. O heartbeat só é
        // zerado depois que a alteração já entrou no fluxo local de persistência.
        await updateDatabase({ ...currentDBState, people: updatedPeople }, false, false);
        writeHeartbeat({
          personId: session.personId,
          accumulatedSeconds: 0,
          lastActive: nowIso,
          lastFlushAt: Date.now(),
        });
        lastPushTimeRef.current = Date.now();
      } finally {
        activityFlushInProgressRef.current = false;
      }
    };

    const recordHeartbeat = () => {
      if (document.visibilityState === 'hidden') return;
      const heartbeat = readHeartbeat();
      heartbeat.accumulatedSeconds += 30;
      heartbeat.lastActive = new Date().toISOString();
      writeHeartbeat(heartbeat);
      void flushHeartbeat(false);
    };

    // Recupera atividade leve que tenha ficado pendente após fechamento/reabertura.
    void flushHeartbeat(false);
    const interval = window.setInterval(recordHeartbeat, 30000);

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') void flushHeartbeat(true);
    };
    const handlePageHide = () => { void flushHeartbeat(true); };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
      void flushHeartbeat(true);
    };
  }, [session?.personId, versionSyncReady]);


  // Initial load: IndexedDB é a réplica local principal; localStorage fica
  // apenas como fallback de migração/recuperação. Nenhum dado local é enviado
  // antes da Outbox e das validações normais de geração.
  useEffect(() => {
    let cancelled = false;
    void initializeDBAsync().then(initialDb => {
      if (cancelled) return;
      // O cursor vem do mesmo envelope dos dados, nunca de uma chave separada.
      const restoredRevision = getReplicaMeta()?.revision || 0;
      serverRevisionRef.current = restoredRevision;
      setServerRevision(restoredRevision);
      restoreOfficialIndicators(currentScopeKey());
      setAttendancePending(getOwnSyncQueue().some(q => q.type === 'attendances'));
      dbRef.current = initialDb;
      setDb(initialDb);
    }).catch(error => {
      console.warn('[Cache] Falha ao restaurar cache local; Supabase fará a reconciliação:', error);
      if (!cancelled) {
        const emptyDb: AppDatabase = {
          people: [], departments: [], attendances: [], goals: [], pastoralLogs: [],
          activityLogs: [], weeklyMissions: [], specialMissions: [], messageHistory: [], events: [],
        };
        dbRef.current = emptyDb;
        setDb(emptyDb);
      }
    });
    return () => { cancelled = true; };
  }, []);

  // Reenvia SOMENTE as operações realmente registradas na fila offline. O fluxo
  // antigo fazia merge do banco local inteiro e podia ressuscitar cadastros que
  // existiam apenas no cache de um aparelho. Desde a v6.9.5 o Supabase é o master.
  /** Substitui a cópia local pela oficial, preservando a fila e o que só existia aqui. */
  const adoptFullSnapshot = async (cloudData: any, reason: string): Promise<{ database: AppDatabase; revision: number }> => {
    const revision = Number(cloudData?.server_revision || 0);
    const local = dbRef.current;
    const meta = getReplicaMeta();
    const scopeKey = currentScopeKey();
    // Cópias antigas não registravam o acesso; não dá para afirmar que era o mesmo.
    const sameScope = !!meta && meta.scopeKey === scopeKey;
    if (!Array.isArray(cloudData?.people) || !Array.isArray(cloudData?.attendances) || !(revision > 0)) {
      throw new Error('Snapshot incompleto recebido do Supabase');
    }
    if (cloudData.dataGeneration && cloudData.dataGeneration !== DATA_GENERATION) throw new Error('Geração de dados divergente');
    if (cloudData.people.length === 0 && (local?.people?.length || 0) > 1) {
      throw new Error('Snapshot sem pessoas: cópia local mantida');
    }
    const official = cloudPayloadToDatabase(cloudData);
    const { report, orphans } = compareReplicas(local, official, {
      reason, sameScope: sameScope || !meta, previousRevision: meta?.revision || Number(localStorage.getItem('pm_server_revision') || 0),
      serverRevision: revision, pending: getSyncQueue(),
    });
    const kept = await keepOrphans(scopeKey, orphans);
    if (currentScopeKey() !== scopeKey) throw new Error('SCOPE_CHANGED');
    if (!kept) {
      // Sem onde guardar à parte: mantém na cópia em vez de perder.
      for (const { type, row } of orphans) (official as any)[type] = [...((official as any)[type] || []), row];
    }
    try { localStorage.setItem('pm_reconcile_report', JSON.stringify({ ...report, orphansKept: kept })); } catch {}
    setReplicaMeta({ revision, scopeKey, fullSnapshotAt: new Date().toISOString() });
    fullRequestedRef.current = false;
    return { database: applyPendingSyncOverlay(official), revision };
  };

  const fullReasonNow = () => fullSnapshotReason({
    meta: getReplicaMeta(), scopeKey: currentScopeKey(), peopleCount: dbRef.current?.people?.length || 0,
    now: Date.now(), requested: fullRequestedRef.current,
  });

  const advanceReplicaRevision = (revision: number) => {
    const meta = getReplicaMeta();
    if (meta) setReplicaMeta({ ...meta, revision });
  };

  /** Indicador oficial; falha aqui nunca interrompe a sincronização dos dados. */
  const refreshIndicators = async (force: boolean) => {
    const scopeKey = currentScopeKey();
    const known = getOfficialIndicators();
    const due = force || !known || known.scopeKey !== scopeKey || known.asOf !== getLocalDateISO()
      || Date.now() - Date.parse(known.receivedAt) >= INDICATOR_REFRESH_MS;
    if (due && Date.now() >= indicatorsRetryAtRef.current) {
      try {
        const payload = await apiGetAttendanceIndicators();
        if (currentScopeKey() !== scopeKey) return;
        const parsed = parseIndicatorPayload(payload, scopeKey);
        if (parsed) storeOfficialIndicators(parsed);
        else {
          // Função ausente ou perfil não habilitado: não insiste a cada ciclo.
          indicatorsRetryAtRef.current = Date.now() + 60 * 60 * 1000;
          storeOfficialIndicators(null);
        }
      } catch (error) {
        console.warn('[Indicadores] Banco não respondeu; último valor segue identificado como desatualizado:', error);
      }
    } else if (!force) return;
    setAttendancePending(getOwnSyncQueue().some(q => q.type === 'attendances'));
    // Nova referência invalida os cálculos memorizados das telas; conteúdo idêntico, nada vai à fila.
    if (dbRef.current) {
      const refreshed = { ...dbRef.current, attendances: [...dbRef.current.attendances] };
      dbRef.current = refreshed;
      setDb(refreshed);
    }
  };

  const refreshPendingFlag = () => {
    const pending = getPendingSyncQueue().length > 0;
    if (pending) localStorage.setItem('pm_pending_sync', 'true');
    else localStorage.removeItem('pm_pending_sync');
    setHasPendingSync(pending);
  };

  const runPendingPush = async () => {
    if (!navigator.onLine) return;
    if (!isCurrentDataGenerationActive()) return;
    if (pushInProgressRef.current) return;
    const currentDb = dbRef.current;
    if (!currentDb) return;

    const retryQueue = getSendableQueue();
    if (retryQueue.length === 0) {
      // Pode restar algo retido em conflito: continua visível como pendente.
      refreshPendingFlag();
      return;
    }

    // Log detalhado da fila para debug
    const queueByType = retryQueue.reduce((acc, item) => {
      acc[item.type] = (acc[item.type] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    console.log('[Sync] 📋 Fila de sincronização:', queueByType, '| Total:', retryQueue.length);

    pushInProgressRef.current = true;
    setIsSyncing(true);
    const revisionBeforePush = serverRevisionRef.current;
    console.log(`[Sync] ▶ PUSH: ${retryQueue.length} itens → Supabase (rev ${revisionBeforePush})`);
    markSyncQueueInFlight(retryQueue, true);
    try {
      const response = await apiPushPatches(retryQueue);
      const versionConflicts = Array.isArray(response?.errors)
        ? response.errors.filter((err: any) => err?.code === 'BASE_VERSION_CONFLICT')
        : [];
      if (Array.isArray(response?.errors)) markSyncQueueRejected(response.errors);
      const acknowledgedIds = new Set(response?.acknowledged_operation_ids || []);
      const acknowledgedItems = retryQueue.filter(item => acknowledgedIds.has(item.id));
      const unacknowledgedItems = retryQueue.filter(item => !acknowledgedIds.has(item.id));
      
      // Log detalhado do resultado
      const ackByType = acknowledgedItems.reduce((acc, item) => {
        acc[item.type] = (acc[item.type] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);
      const nackByType = unacknowledgedItems.reduce((acc, item) => {
        acc[item.type] = (acc[item.type] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);
      
      console.log(`[Sync] ✅ PUSH OK: ${acknowledgedItems.length} ACK`, ackByType, `| ${unacknowledgedItems.length} não-ACK`, nackByType, `(nova rev: ${response?.server_revision || '?'})`);
      
      // Reset retry count para itens que foram confirmados
      acknowledgedItems.forEach(item => {
        pushRetryCountRef.current.delete(item.id);
      });
      
      acknowledgeSyncQueue(acknowledgedItems);
      markSyncQueueInFlight(unacknowledgedItems, false);

      // ═══════════════════════════════════════════════════════════════════
      // SEMPRE fazer pull após push — garante que o estado local reflita
      // o que outros aparelhos adicionaram (chamadas simultâneas, etc.)
      // Mesmo que o push tenha falhado parcialmente, o pull traz o estado
      // canônico do Supabase e evita que o merge local sobrescreva presenças
      // de outro aparelho.
      // ═══════════════════════════════════════════════════════════════════
      try {
        const scopeAtPull = currentScopeKey();
        const fullReason = fullReasonNow();
        const delta = fullReason ? { reset_required: true } : await apiPullChanges(revisionBeforePush);
        // Só compara conflito com a linha que o servidor realmente enviou. A
        // cópia local já contém a edição pendente e pareceria igual a ela.
        let conflictRows: AppDatabase | null = fullReason ? null : cloudPayloadToDatabase(delta.changes || {});
        if (!delta.reset_required && versionConflicts.some((conflict: any) => {
          const item = retryQueue.find(q => q.id === conflict.operation_id);
          if (!item || !needsServerRow(item)) return false;
          const row = (conflictRows as any)?.[item.type]?.find((r: any) => String(r.id ?? r.month) === item.itemId);
          return !row || Number(row.version || 0) < Number(conflict.current_version || 0);
        })) delta.reset_required = true;
        const changedEntities = delta.changes ? Object.keys(delta.changes).filter(k => delta.changes[k]?.length > 0) : [];
        console.log(`[Sync] ⬇ PULL: rev ${delta.server_revision || '?'} | ${delta.reset_required ? 'RESET' : 'delta'} | mudanças: ${changedEntities.length > 0 ? changedEntities.join(', ') : 'nenhuma'}`);
        let canonicalDb: AppDatabase;
        let confirmedRevision: number;
        if (delta.reset_required) {
          const cloudData = await apiGetData();
          if (currentScopeKey() !== scopeAtPull) throw new Error('SCOPE_CHANGED');
          conflictRows = cloudPayloadToDatabase(cloudData);
          resolveSyncConflicts(versionConflicts, conflictRows);
          const adopted = await adoptFullSnapshot(cloudData, fullReason || (versionConflicts.length ? 'conflito' : 'pedido-do-servidor'));
          canonicalDb = adopted.database;
          confirmedRevision = adopted.revision;
        } else {
          if (currentScopeKey() !== scopeAtPull) throw new Error('SCOPE_CHANGED');
          resolveSyncConflicts(versionConflicts, conflictRows!);
          canonicalDb = applyPendingSyncOverlay(applyServerDelta(dbRef.current || currentDb, delta.changes || {}, delta.activity_log_count));
          // Nunca usar a revisão da resposta do push: ela não prova que o delta chegou.
          confirmedRevision = Number(delta.server_revision || revisionBeforePush);
          advanceReplicaRevision(confirmedRevision);
        }
        setServerRevision(confirmedRevision);
        serverRevisionRef.current = confirmedRevision;
        try { localStorage.setItem('pm_server_revision', String(confirmedRevision)); } catch {}
        setDb(canonicalDb);
        dbRef.current = canonicalDb;
        saveDB(canonicalDb);
        initialSnapshotLoadedRef.current = true;
        setHasInitialServerSnapshot(true);
        const syncedAt = new Date().toISOString();
        setLastSyncedAt(syncedAt);
        setSyncConnectionError(false);
        try { localStorage.setItem('pm_last_synced_at', syncedAt); } catch {}
        console.log('[Outbox] Pós-push pull aplicado — estado local sincronizado com Supabase');
        void refreshIndicators(delta.reset_required || !!delta.changes?.attendances?.length || !!delta.changes?.people?.length);
      } catch (pullErr) {
        setSyncConnectionError(true);
        console.warn('[Outbox] Pull pós-push falhou (push já confirmado):', pullErr);
      }

      // Tratar itens não confirmados - aplicar retry com backoff
      if (unacknowledgedItems.length > 0) {
        const now = Date.now();
        unacknowledgedItems.forEach(item => {
          const retryKey = item.id;
          const currentRetry = pushRetryCountRef.current.get(retryKey) || 0;
          
          // Verificar se deve fazer retry (backoff exponencial: 2s, 4s, 8s, 16s, 30s max)
          const backoffMs = Math.min(30000, 2000 * Math.pow(2, currentRetry));
          const lastAttempt = pushRetryCountRef.current.get(`${retryKey}_lastAttempt`) || 0;
          
          if (now - lastAttempt < backoffMs) {
            // Ainda não é hora de retentar
            return;
          }
          
          // Incrementar contador e marcar timestamp
          pushRetryCountRef.current.set(retryKey, currentRetry + 1);
          pushRetryCountRef.current.set(`${retryKey}_lastAttempt`, now);
          
          // NUNCA descartar alteração de negócio por número de tentativas.
          // Depois de 5 falhas, mantemos a operação na Outbox e apenas
          // reduzimos a frequência dos retries. Ela só sai mediante ACK.
          if (currentRetry >= 5) {
            console.warn(`[Outbox] Item ${item.id} continua pendente após ${currentRetry + 1} tentativas; preservado na fila`);
          }
        });
        
        // Reagendar próximo push se ainda houver itens
        const remainingQueue = getSendableQueue();
        if (remainingQueue.length > 0) {
          refreshPendingFlag();
          
          // Agendar próximo retry em 2-5s
          // Recusa repetida espaça as tentativas até 1 min, em vez de insistir a cada 2-5s.
          const attempts = Math.max(0, ...remainingQueue.map(q => Number(q.retryCount || 0)));
          const nextRetry = Math.min(60000, 2000 * Math.pow(2, Math.min(5, attempts))) + Math.random() * 3000;
          
          setTimeout(() => {
            if (navigator.onLine && pushInProgressRef.current === false) {
              runPendingPush();
            }
          }, nextRetry);
          
          console.log(`[Outbox] ${unacknowledgedItems.length} itens não confirmados, reagendando retry em ${Math.round(nextRetry/1000)}s`);
        }
      } else if (getSendableQueue().length > 0) {
        // Edição feita durante o envio, ou próxima operação do mesmo registro.
        setTimeout(() => { void runPendingPushRef.current(); }, 300);
      }
      refreshPendingFlag();
    } catch (e: any) {
      markSyncQueueInFlight(retryQueue, false);
      
      // Conflitos chegam por operação em response.errors. Aqui é falha do envio
      // inteiro: a fila fica intacta e o retry usa os mesmos identificadores.
      console.warn('[Outbox] Falha ao sincronizar pendências:', e);

      // O operation_id é idempotente e deve permanecer estável em falhas/timeout.
      // Regenerá-lo poderia reaplicar uma operação que o servidor já confirmou
      // antes de a resposta se perder na rede. Mantemos o UUID até receber ACK.

      // ═══ FASE 1 — RETRY SEM FILA OFFLINE ═══
      // Itens já estão na fila (enqueueDatabaseChanges). Basta agendar retry.
      // Não setamos pm_pending_sync — a fila (getSyncQueue) já é a verdade.
      refreshPendingFlag();
      
      // Agendar retry automático em caso de erro de rede
      if (navigator.onLine) {
        const retryDelay = Math.min(30000, 3000 * Math.pow(2, Math.min(4, (pushRetryCountRef.current.get('global') || 0))));
        pushRetryCountRef.current.set('global', (pushRetryCountRef.current.get('global') || 0) + 1);
        
        setTimeout(() => {
          pushRetryCountRef.current.set('global', Math.max(0, (pushRetryCountRef.current.get('global') || 1) - 1));
          if (navigator.onLine && pushInProgressRef.current === false) {
            runPendingPush();
          }
        }, retryDelay);
        
        console.log(`[Outbox] Retry automático em ${Math.round(retryDelay/1000)}s`);
      }
    } finally {
      setIsSyncing(false);
      pushInProgressRef.current = false;
    }
  };
  runPendingPushRef.current = runPendingPush;

  // Push proativo no startup: se houver pendências locais (ex: ficou offline e fechou a aba),
  // sincroniza com o servidor ANTES do primeiro pull para não perder alterações.
  useEffect(() => {
    if (!db) return;
    if (!versionSyncReady) return;
    runPendingPush();
  }, [db, versionSyncReady]);

  // Generate weekly mission for all applicable leaders automatically
  useEffect(() => {
    if (!db || !activeSession?.personId || !versionSyncReady || !isCurrentDataGenerationActive()) return;
    
    let currentDb = db;
    let changed = false;

    // F3 — v6.7.0: inclui Pastor/Admin/Secretaria na criação automática de missão
    const allMissionRoles = currentDb.people.filter(p => 
      (p.role === 'Multiplicador' || p.role === 'Líder' || p.role === 'Pastor' || p.role === 'Pastor Admin' || p.role === 'Secretaria Geral') &&
      !p.deleted &&
      p.status === 'Ativo'
    );
    
    allMissionRoles.forEach(m => {
      const nextDb = createWeeklyMissionIfMissing(currentDb, m, getWeekKey());
      if (nextDb !== currentDb) {
        currentDb = nextDb;
        changed = true;
      }
    });

    if (changed) {
      // Corrige bug de auditoria: criação automática de missão NÃO é interação do usuário
      updateDatabase(currentDb, false, true);
    }
  }, [db, activeSession?.personId, versionSyncReady]);

  const isAdmin = activeSession?.role === 'Pastor Admin' || activeSession?.role === 'Pastor' || activeSession?.role === 'Secretaria Geral';

  // Snapshot inicial único + Realtime; polling de 30s fica apenas como fallback.
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [hasPendingSync, setHasPendingSync] = useState<boolean>(() => {
    // Reflete pendências persistidas (ex: edições offline de sessão anterior)
    try { return getPendingSyncQueue().length > 0; } catch { return false; }
  });
  const [forcePasswordChange, setForcePasswordChange] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [serverRevision, setServerRevision] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('pm_server_revision');
      return saved ? parseInt(saved, 10) : 0;
    } catch {
      return 0;
    }
  });
  const [lastSyncedAt, setLastSyncedAt] = useState<string>(() => {
    try { return localStorage.getItem('pm_last_synced_at') || ''; } catch { return ''; }
  });
  const [syncConnectionError, setSyncConnectionError] = useState(false);
  const [syncClock, setSyncClock] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setSyncClock(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);
  const currentSyncStatus = syncStatus({online: isOnline, syncing: isSyncing, pending: hasPendingSync, lastResponse: lastSyncedAt, error: syncConnectionError, now: Math.max(syncClock, Date.now())});
  const [hasInitialServerSnapshot, setHasInitialServerSnapshot] = useState<boolean>(() => isCurrentDataGenerationActive());

  // Evita reordenar a lista de perfis online a cada troca de tela, abertura
  // de menu ou atualização visual. Revalida quando chega novo banco/sync.
  const onlineProfiles = useMemo(() => {
    if (!db) return [];
    const now = Date.now();
    const onlineThresholdMs = 10 * 60 * 1000;
    return db.people
      .filter(p => p.lastActive && !p.deleted && p.role !== 'Membro')
      .map(p => ({ ...p, lastActiveDate: new Date(p.lastActive!) }))
      .filter(p => !isNaN(p.lastActiveDate.getTime()) && now - p.lastActiveDate.getTime() <= onlineThresholdMs)
      .sort((a, b) => b.lastActiveDate.getTime() - a.lastActiveDate.getTime());
  }, [db?.people, lastSyncedAt]);

  // Pré-carrega as telas mais usadas somente depois que a sessão e os dados
  // oficiais estiverem prontos. Em conexões lentas/baixo consumo, não pré-carrega.
  useEffect(() => {
    if (!session?.sessionToken || !versionSyncReady || !hasInitialServerSnapshot || !isOnline) return;
    scheduleMobileNavigationWarmup();
  }, [session?.sessionToken, versionSyncReady, hasInitialServerSnapshot, isOnline]);
  const serverRevisionRef = useRef(serverRevision);
  const initialSnapshotLoadedRef = useRef(isCurrentDataGenerationActive());
  useEffect(() => { serverRevisionRef.current = serverRevision; }, [serverRevision]);
  // Permite disparar um pull imediato após salvar (tempo real):
  // quando um push termina, buscamos as mudanças dos outros aparelhos na hora.
  const loadFromServerRef = useRef<(() => Promise<void>) | null>(null);
  // Evita múltiplos pulls simultâneos (polling + online + focus disparando juntos → menos carga no servidor)
  const loadInProgressRef = useRef<boolean>(false);
  const pendingLoadRef = useRef<boolean>(false);
  const lastForegroundSyncRef = useRef<number>(0);
  const versionLifecycleStartedRef = useRef(false);

  // Geração Supabase master: no primeiro acesso nenhum cache antigo é enviado.
  // O aparelho recebe o snapshot Supabase, ativa a geração e, somente daí em
  // diante, pode criar operações offline pertencentes à geração atual.
  useEffect(() => {
    if (!db || !isOnline || !session?.sessionToken || versionLifecycleStartedRef.current) return;
    versionLifecycleStartedRef.current = true;
    let cancelled = false;
    let versionTimer: any;
    let retryTimer: any;
    let readyNoticeTimer: any;
    let updateReloadTimer: any;
    let retryAttempt = 0;

    // Mostra um aviso que some sozinho depois de alguns segundos (não fica preso na tela).
    const flashNotice = (kind: 'checking' | 'updating' | 'syncing' | 'ready' | 'warning', text: string, ms = 2500) => {
      setVersionNotice({ kind, text });
      if (readyNoticeTimer) clearTimeout(readyNoticeTimer);
      readyNoticeTimer = setTimeout(() => setVersionNotice(null), ms);
    };

    const installNewVersion = async (targetVersion: string) => {
      const previousReloadTarget = sessionStorage.getItem('pm_update_reload_target');
      if (previousReloadTarget === targetVersion) {
        setVersionNotice({ kind: 'warning', text: `A versão ${targetVersion} já foi solicitada. Reabra o app se a atualização ainda não apareceu.` });
        return;
      }

      if (getSyncQueue().length > 0) {
        try {
          await runPendingPushRef.current();
        } catch (error) {
          console.warn('[VersionSync] Pendências continuam seguras para o próximo envio:', error);
        }
      }

      persistPreUpdateCheckpoint(dbRef.current, getSyncQueue(), APP_VERSION);
      localStorage.setItem('pm_update_target_version', targetVersion);
      sessionStorage.setItem('pm_update_reload_target', targetVersion);
      setVersionNotice({ kind: 'updating', text: `Instalando automaticamente a versão ${targetVersion}…` });

      let reloadStarted = false;
      const reloadWithLatestAssets = () => {
        if (reloadStarted) return;
        const activeElement = document.activeElement;
        const userIsEditing = activeElement instanceof HTMLInputElement
          || activeElement instanceof HTMLTextAreaElement
          || activeElement instanceof HTMLSelectElement
          || activeElement?.getAttribute('contenteditable') === 'true';
        const dialogIsOpen = Array.from(document.querySelectorAll<HTMLElement>('.modal-overlay, [role="dialog"]'))
          .some(element => !element.hidden && element.getClientRects().length > 0);

        if (userIsEditing || dialogIsOpen || pushInProgressRef.current) {
          setVersionNotice({ kind: 'warning', text: `Versão ${targetVersion} pronta. A atualização será aplicada assim que o cadastro atual for fechado.` });
          updateReloadTimer = window.setTimeout(reloadWithLatestAssets, 3000);
          return;
        }

        reloadStarted = true;
        window.location.reload();
      };

      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.addEventListener('controllerchange', reloadWithLatestAssets, { once: true });
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map(async registration => {
          await registration.update();
          registration.waiting?.postMessage({ type: 'SKIP_WAITING' });
          if (registration.installing) {
            registration.installing.addEventListener('statechange', () => {
              registration.waiting?.postMessage({ type: 'SKIP_WAITING' });
            });
          }
        }));
      }

      updateReloadTimer = window.setTimeout(reloadWithLatestAssets, 1500);
    };

    const runLifecycle = async () => {
      try {
        // O Supabase/Vercel controla CORS e origem; previews da Vercel são aceitos.
        const firstActivation = !isCurrentDataGenerationActive();
        if (firstActivation) {
          setVersionNotice({ kind: 'updating', text: 'Baixando uma vez o banco oficial do Supabase…' });
          const confirmedCloud = await apiGetData();
          if (cancelled) return;
          if (confirmedCloud.appVersion && isVersionNewer(confirmedCloud.appVersion, APP_VERSION)) {
            await installNewVersion(confirmedCloud.appVersion);
            return;
          }
          if (confirmedCloud.dataGeneration !== DATA_GENERATION) throw new Error('Geração de dados divergente');
          if (!Array.isArray(confirmedCloud.people) || !Array.isArray(confirmedCloud.attendances)) {
            throw new Error('Snapshot incompleto recebido do Supabase');
          }
          setVersionNotice({ kind: 'syncing', text: 'Validando e aplicando o banco oficial do Supabase…' });
          const canonicalDb = applyPendingSyncOverlay(cloudPayloadToDatabase(confirmedCloud));
          setReplicaMeta({ revision: Number(confirmedCloud.server_revision || 0), scopeKey: currentScopeKey(), fullSnapshotAt: new Date().toISOString() });
          saveDB(canonicalDb);
          activateCurrentDataGeneration(Number(confirmedCloud.server_revision || 0));
          // Aparelho novo já recebeu o snapshot oficial: marca a limpeza como feita
          // para não reconciliar de novo na próxima execução.
          localStorage.setItem(AUTO_RECONCILE_KEY, AUTO_RECONCILE_VALUE);
          setDb(canonicalDb);
          dbRef.current = canonicalDb;
          
          // Preservar fila de sincronização: não limpar sem antes verificar
          // Itens de gerações antigas são filtrados automaticamente pelo getSyncQueue()
          const queueBeforeActivation = getSyncQueue();
          if (queueBeforeActivation.length > 0) {
            console.log(`[Outbox] Preservando ${queueBeforeActivation.length} itens da fila durante ativação da geração`);
            localStorage.setItem('pm_pending_sync', 'true');
            setHasPendingSync(true);
          }
          
          // Não limpar mais a fila automaticamente - itens antigos são filtrados por geração
          // clearSyncQueue();  // Removido: preservar itens válidos da geração atual
          localStorage.removeItem('pm_pending_sync');
          localStorage.removeItem('pm_update_target_version');
          localStorage.setItem('pm_last_migrated_version', APP_VERSION);
          localStorage.setItem('pm_schema_version', String(SCHEMA_VERSION));
          localStorage.setItem('pm_version_migration_report', JSON.stringify({
            version: APP_VERSION,
            dataGeneration: DATA_GENERATION,
            completedAt: new Date().toISOString(),
            mode: 'initial-supabase-snapshot-then-realtime-delta',
            discardedLegacyState: true,
            server_revision: confirmedCloud.server_revision,
          }));
          const confirmedRevision = Number(confirmedCloud.server_revision || 0);
          setServerRevision(confirmedRevision);
          serverRevisionRef.current = confirmedRevision;
          try { localStorage.setItem('pm_server_revision', String(confirmedRevision)); } catch {}
          const syncedAt = new Date().toISOString();
          setLastSyncedAt(syncedAt);
          setSyncConnectionError(false);
          try { localStorage.setItem('pm_last_synced_at', syncedAt); } catch {}
          console.log('[Outbox] Patches confirmados e delta canônico do Supabase aplicado');
          // Aviso de conclusão aparece e some sozinho em ~2,5s (não fica preso)
          flashNotice('ready', 'Banco oficial do Supabase aplicado com sucesso', 2500);
        } else {
          // Em aparelhos já ativados, não baixa novamente o banco inteiro. A
          // Outbox e o polling incremental assumem a partir do cursor salvo.
          const latest = await apiGetVersionInfo();
          if (latest.appVersion && isVersionNewer(latest.appVersion, APP_VERSION)) {
            await installNewVersion(latest.appVersion);
            return;
          }

          // LIMPEZA AUTOMÁTICA (uma única vez): aparelhos que ficaram com banco
          // divergente (contagens de membros diferentes, contatos não
          // sincronizados em tempo real) convergem sozinhos com o Supabase. Nenhum
          // usuário precisa clicar em "Forçar Download (Pull)".
          if (false && localStorage.getItem(AUTO_RECONCILE_KEY) !== AUTO_RECONCILE_VALUE) {
            setVersionNotice({ kind: 'syncing', text: 'Conferindo uma vez o banco oficial do Supabase…' });
            // 1) Envia pendências offline primeiro (não perde edições legítimas)
            if (getSyncQueue().length > 0) {
              try { await runPendingPushRef.current(); } catch {}
            }
            // 2) Baixa o snapshot completo e substitui o cache local
            const cleanCloud = await apiGetData();
            if (!cancelled && cleanCloud && !cleanCloud.error) {
              const cleanDb = applyPendingSyncOverlay(cloudPayloadToDatabase(cleanCloud));
              const cleanRev = Number(cleanCloud.server_revision || 0);

              // PRESERVA exclusões locais pendentes: se o usuário excluiu um
              // contato e o push ainda não foi confirmado pelo Supabase, o
              // snapshot não pode restaurá-lo. Sem isso, contatos excluídos
              // "voltam" após atualizar a página.
              const pendingDeletes = new Set(
                getSyncQueue().filter(q => q.type === 'people' && q.operation === 'DELETE').map(q => q.itemId)
              );
              if (pendingDeletes.size > 0) {
                const currentDb = dbRef.current;
                if (currentDb) {
                  const localDeletedById = new Map(
                    (currentDb.people || [])
                      .filter(p => pendingDeletes.has(String(p.id)) && p.deleted)
                      .map(p => [String(p.id), p])
                  );
                  if (localDeletedById.size > 0) {
                    console.log(`[Reconcile] 🛡️ Preservando ${localDeletedById.size} exclusão(ões) local(is) pendente(s)`);
                    cleanDb.people = (cleanDb.people || []).map(p =>
                      localDeletedById.get(String(p.id)) || p
                    );
                  }
                }
              }

              saveDB(cleanDb);
              setDb(cleanDb);
              dbRef.current = cleanDb;
              setServerRevision(cleanRev);
              serverRevisionRef.current = cleanRev;
              try { localStorage.setItem('pm_server_revision', String(cleanRev)); } catch {}
              // Aparelho agora espelha o Supabase: limpa o restante da fila local
              // SOMENTE se não houver pendências não confirmadas. Nunca
              // descartar uma exclusão/edição que ainda não recebeu ACK.
              if (getSyncQueue().length === 0) {
                try { localStorage.removeItem('pm_sync_queue'); } catch {}
              }
              try { localStorage.removeItem('pm_pending_sync'); } catch {}
              setHasPendingSync(getSyncQueue().length > 0);
              localStorage.setItem(AUTO_RECONCILE_KEY, AUTO_RECONCILE_VALUE);
              const syncedAt = new Date().toISOString();
              setLastSyncedAt(syncedAt);
              setSyncConnectionError(false);
              try { localStorage.setItem('pm_last_synced_at', syncedAt); } catch {}
              initialSnapshotLoadedRef.current = true;
              setHasInitialServerSnapshot(true);
              console.log('[Reconcile] Limpeza automática concluída — banco igualado ao Supabase');
            }
          }

          // SEMPRE processa a fila de sincronização antes de considerar os
          // dados locais válidos. Isso evita que registros excluídos
          // localmente sejam sobrescritos pelo servidor durante a
          // inicialização (contatos que "voltam" após atualizar a página).
          if (getSyncQueue().length > 0) {
            try { await runPendingPushRef.current(); } catch (err) {
              console.warn('[Startup] Falha ao processar fila de sincronização: ', err);
            }
          }

          initialSnapshotLoadedRef.current = true;
          setHasInitialServerSnapshot(true);
          setVersionNotice(null);
        }
        retryAttempt = 0;
        setVersionSyncReady(true);

        versionTimer = setInterval(async () => {
          try {
            const latest = await apiGetVersionInfo();
            if (latest.appVersion && isVersionNewer(latest.appVersion, APP_VERSION)) await installNewVersion(latest.appVersion);
          } catch (error) {
            console.warn('[VersionSync] Consulta periódica de versão falhou:', error);
          }
        }, 60000);
      } catch (error) {
        console.error('[VersionSync] Reconciliação inicial falhou:', error);
        const retryDelay = Math.min(15000, 2500 * Math.pow(2, retryAttempt++));
        const pendingActivation = !isCurrentDataGenerationActive();
        if (pendingActivation) {
          setVersionNotice({
            kind: 'warning',
            text: `Aguardando o banco oficial do Supabase. Nenhum dado antigo será enviado; nova tentativa em ${Math.ceil(retryDelay / 1000)}s…`,
          });
        } else {
          setVersionNotice(null);
        }
        if (!cancelled) retryTimer = setTimeout(runLifecycle, retryDelay);
      }
    };

    runLifecycle();
    return () => {
      cancelled = true;
      versionLifecycleStartedRef.current = false;
      if (versionTimer) clearInterval(versionTimer);
      if (retryTimer) clearTimeout(retryTimer);
      if (readyNoticeTimer) clearTimeout(readyNoticeTimer);
      if (updateReloadTimer) clearTimeout(updateReloadTimer);
    };
  }, [!!db, isOnline, session?.sessionToken]);

  useEffect(() => {
    if (!versionSyncReady) return;
    // Carrega dados do servidor ao abrir o app
    // ⚠️ SISTEMA DE SINCRONIZAÇÃO FINALIZADO v5.8.0 — Não alterar sem autorização do Pastor Wagner
    const loadFromServer = async () => {
      console.log('[Sync] 🔄 loadFromServer chamado | online:', navigator.onLine, '| fila:', getSyncQueue().length, '| rev:', serverRevisionRef.current);
      if (!navigator.onLine) return;
      if (pushInProgressRef.current) return;
      if (loadInProgressRef.current) {
        // Realtime/focus pode chegar enquanto um pull está em andamento. Não abre
        // uma segunda requisição, mas também não perde o sinal: refaz uma vez ao final.
        pendingLoadRef.current = true;
        return;
      }

      // Supabase/PostgreSQL é a fonte única da verdade.
      // Se há itens na fila (edições feitas online que falharam o push),
      // envia primeiro. O pull abaixo traz o estado canônico do Supabase.
      if (getSendableQueue().length > 0) {
        await runPendingPushRef.current();
      }

      loadInProgressRef.current = true;
      const scopeAtStart = currentScopeKey();
      const revisionAtStart = serverRevisionRef.current;
      // Resposta pedida antes de trocar de conta/departamento, ou superada por
      // outra mais nova, não pode ser aplicada.
      const outdated = (revision: number) => {
        if (currentScopeKey() !== scopeAtStart) { pendingLoadRef.current = true; return true; }
        return serverRevisionRef.current !== revisionAtStart && revision < serverRevisionRef.current;
      };
      try {
        // ═══ SNAPSHOT COMPLETO vs DELTA ═══
        // O delta só é seguro sobre uma cópia íntegra do MESMO acesso. Sem isso
        // (ou uma vez por dia, como conferência) baixa a cópia completa.
        const attendancesBefore = dbRef.current?.attendances;
        const localReplicaMissing = !dbRef.current?.people?.length;
        const isStale = !initialSnapshotLoadedRef.current
          || !serverRevisionRef.current
          || localReplicaMissing
          || !!fullReasonNow();

        if (isStale) {
          // ═══ FULL SNAPSHOT — Supabase é a ÚNICA fonte de verdade ═══
          // Antes de substituir o estado local, garante que todas as
          // pendências da fila sejam enviadas com sucesso. Isso evita
          // perder criações/edições feitas localmente mas não sincronizadas.
          console.log('[Sync] ⬇ FULL SNAPSHOT: primeira carga ou motivo:', fullReasonNow());
          
          // Força push de todas as pendências antes do snapshot
          const pendingQueue = getSendableQueue();
          if (pendingQueue.length > 0) {
            console.log(`[Sync] 🔄 Enviando ${pendingQueue.length} pendências antes do snapshot...`);
            try {
              await runPendingPushRef.current();
            } catch (pushErr) {
              console.warn('[Sync] Push pré-snapshot falhou, tentando novamente...', pushErr);
              // Tenta mais uma vez com delay
              await new Promise(r => setTimeout(r, 2000));
              try { await runPendingPushRef.current(); } catch {}
            }
          }
          
          const cloudData = await apiGetData();
          if (!cloudData || cloudData.error) { setSyncConnectionError(true); return; }
          if (cloudData.appVersion && isVersionNewer(cloudData.appVersion, APP_VERSION)) {
            if ('serviceWorker' in navigator) {
              const registrations = await navigator.serviceWorker.getRegistrations();
              await Promise.all(registrations.map(registration => registration.update()));
            }
            console.warn('[VersionSync] Atualização disponível sem reload automático:', cloudData.appVersion); return;
            return;
          }
          if (outdated(Number(cloudData.server_revision || 0))) return;
          // As pendências são reaplicadas por cima; o que não tem operação na
          // fila é guardado à parte, não misturado aos dados oficiais.
          const adopted = await adoptFullSnapshot(cloudData, fullReasonNow() || 'primeira-carga');
          const nextDb = adopted.database;
          const nextRevision = adopted.revision;

          setDb(nextDb);
          dbRef.current = nextDb;
          saveDB(nextDb);
          setServerRevision(nextRevision);
          serverRevisionRef.current = nextRevision;
          try { localStorage.setItem('pm_server_revision', String(nextRevision)); } catch {}
          initialSnapshotLoadedRef.current = true;
          setHasInitialServerSnapshot(true);
          const syncedAt = new Date().toISOString();
          setLastSyncedAt(syncedAt);
          setSyncConnectionError(false);
          try { localStorage.setItem('pm_last_synced_at', syncedAt); } catch {}
          console.log(`[Sync] ⬇ FULL OK: rev ${nextRevision} | pessoas: ${nextDb.people?.length || 0}`);
        } else {
          // ═══ DELTA INCREMENTAL — eficiente, só traz mudanças ═══
          const delta = await apiPullChanges(serverRevisionRef.current);
          if (!delta || delta.error) { setSyncConnectionError(true); return; }
          if (delta.appVersion && isVersionNewer(delta.appVersion, APP_VERSION)) {
            if ('serviceWorker' in navigator) {
              const registrations = await navigator.serviceWorker.getRegistrations();
              await Promise.all(registrations.map(registration => registration.update()));
            }
            console.warn('[VersionSync] Atualização disponível sem reload automático:', delta.appVersion); return;
            return;
          }
          if (outdated(Number(delta.server_revision || 0))) return;
          let nextDb = dbRef.current;
          let nextRevision = Number(delta.server_revision || serverRevisionRef.current);
          // Banco com revisão menor que a do aparelho (ex.: restauração de backup).
          if (nextRevision < revisionAtStart) delta.reset_required = true;
          let shouldPersistDatabase = false;
          if (delta.reset_required) {
            console.log('[Sync] 🔄 RESET REQUIRED: baixando snapshot completo');
            const cloudData = await apiGetData();
            if (outdated(Number(cloudData?.server_revision || 0))) return;
            const adopted = await adoptFullSnapshot(cloudData, 'pedido-do-servidor');
            nextDb = adopted.database;
            nextRevision = adopted.revision;
            shouldPersistDatabase = true;
          } else if (nextDb) {
            // Log detalhado das mudanças recebidas
            const changes = delta.changes || {};
            const changedEntities = Object.keys(changes).filter(
              (key) => Array.isArray(changes[key]) && changes[key].length > 0
            );
            const activityLogCountChanged =
              typeof delta.activity_log_count === 'number' &&
              delta.activity_log_count !== Number(nextDb.activityLogCount || 0);
            const changeSummary = Object.entries(changes).map(([entity, items]) => {
              const arr = Array.isArray(items) ? items : [];
              const creates = arr.filter((i: any) => (!i.deleted && !i.version) || i.version === 1).length;
              const updates = arr.filter((i: any) => !i.deleted && i.version > 1).length;
              const deletes = arr.filter((i: any) => i.deleted).length;
              return `${entity}: +${creates}/~${updates}/-${deletes}`;
            }).join(', ');
            console.log(`[Sync] 📊 Delta recebido: ${changeSummary || 'nenhuma mudança'} | rev ${nextRevision}`);

            if (changedEntities.length > 0 || activityLogCountChanged) {
              nextDb = applyPendingSyncOverlay(applyServerDelta(nextDb, changes, delta.activity_log_count));
              shouldPersistDatabase = true;
            }
          }
          advanceReplicaRevision(nextRevision);
          if (nextDb && shouldPersistDatabase) {
            setDb(nextDb);
            dbRef.current = nextDb;
            saveDB(nextDb);
          }
          setServerRevision(nextRevision);
          serverRevisionRef.current = nextRevision;
          try { localStorage.setItem('pm_server_revision', String(nextRevision)); } catch {}
          initialSnapshotLoadedRef.current = true;
          setHasInitialServerSnapshot(true);
          const syncedAt = new Date().toISOString();
          setLastSyncedAt(syncedAt);
          setSyncConnectionError(false);
          try { localStorage.setItem('pm_last_synced_at', syncedAt); } catch {}
          const changedEntities = delta.changes ? Object.keys(delta.changes).filter(k => delta.changes[k]?.length > 0) : [];
          console.log(`[Sync] ⬇ DELTA: rev ${nextRevision} | ${delta.reset_required ? 'RESET' : 'delta'} | ${changedEntities.length > 0 ? changedEntities.join(', ') : 'sem mudanças'}`);
        }
        consecutiveFailuresRef.current = 0;
        void refreshIndicators(isStale || dbRef.current?.attendances !== attendancesBefore);
      } catch (e) {
        setSyncConnectionError(true);
        console.warn('[Polling] Falha ao buscar dados:', e);
        consecutiveFailuresRef.current++;
      } finally {
        loadInProgressRef.current = false;
        if (pendingLoadRef.current) {
          pendingLoadRef.current = false;
          window.setTimeout(() => { void loadFromServerRef.current?.(); }, 250);
        }
      }
    };

    loadFromServerRef.current = loadFromServer;
    let timeoutId: any;
    const consecutiveFailuresRef = { current: 0 };
    const runPolling = async () => {
      await loadFromServer();
      // Realtime é imediato; polling de 30s é apenas fallback. Em falhas de rede,
      // aplica backoff; ao recuperar, retorna ao fallback padrão.
      const fails = consecutiveFailuresRef.current;
      // Polling inteligente: app em segundo plano usa 60s (economiza chamadas ao servidor)
      if (document.visibilityState === 'hidden') {
        timeoutId = setTimeout(runPolling, 60000);
        return;
      }
      let baseDelay = 30000;
      if (fails >= 6) baseDelay = 180000;
      else if (fails >= 5) baseDelay = 120000;
      else if (fails >= 4) baseDelay = 80000;
      else if (fails >= 3) baseDelay = 40000;
      else if (fails >= 2) baseDelay = 20000;
      else if (fails >= 1) baseDelay = 10000;
      timeoutId = setTimeout(runPolling, baseDelay);
    };

    runPolling();
    const handleOffline = () => setIsOnline(false);
    const handleOnline = () => {
      setIsOnline(true);
      setHasInitialServerSnapshot(isCurrentDataGenerationActive());
      // ═══ OFFLINE → ONLINE: push primeiro, depois pull ═══
      // Envia alterações pendentes da fila (feitas offline) antes de buscar dados novos.
      // Isso garante que edições offline cheguem ao Supabase antes do pull.
      if (getSyncQueue().length > 0) {
        console.log(`[Sync] 📡 Reconectou — ${getSyncQueue().length} alterações pendentes sendo enviadas`);
        runPendingPushRef.current().then(() => loadFromServer());
      } else {
        loadFromServer();
      }
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    // Focus + visibility normalmente disparam juntos no celular. Agrupamos esses
    // sinais para evitar dois pulls quase idênticos, sem afetar Realtime/polling.
    const requestForegroundSync = () => {
      if (!navigator.onLine) return;
      const now = Date.now();
      if (now - lastForegroundSyncRef.current < 1500) return;
      lastForegroundSyncRef.current = now;
      void loadFromServerRef.current?.();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') requestForegroundSync();
    };
    const handleFocus = () => requestForegroundSync();
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);

    return () => {
      clearTimeout(timeoutId);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
    };
  }, [versionSyncReady]);

  // Realtime é o caminho principal da v8: o canal público recebe apenas o número
  // da revisão. Os dados reais continuam sendo baixados pelas RPCs autenticadas.
  useEffect(() => {
    if (!versionSyncReady || !session?.sessionToken) return;
    const unsubscribe = apiSubscribeToChanges((revision) => {
      if (!navigator.onLine) return;
      if (Number(revision || 0) <= serverRevisionRef.current) return;
      void loadFromServerRef.current?.();
    });
    return unsubscribe;
  }, [versionSyncReady, session?.sessionToken]);

  const [newPassword, setNewPassword] = useState<string>('');
  const [pwdError, setPwdError] = useState<string>('');

  
  // ⚠️ SISTEMA DE SINCRONIZAÇÃO FINALIZADO v5.8.0 — Não alterar version/updatedAt
  const findDeltas = <T extends { id?: string; month?: string; version?: number; updatedAt?: string; updatedBy?: string; deleted?: boolean | number }>(
    oldArr: T[] | undefined,
    newArr: T[] | undefined,
    sessionUser: string
  ): { modifiedArr: T[]; idsToQueue: string[] } => {
    if (!oldArr) oldArr = [];
    if (!newArr) newArr = [];
    const idsToQueue: string[] = [];
    const modifiedArr: T[] = [...newArr];
    const oldMap = new Map(oldArr.map(item => [item.id || item.month || '', item]));
    const newMap = new Map(newArr.map(item => [item.id || item.month || '', item]));
    
    for (let i = 0; i < modifiedArr.length; i++) {
      const newItem = modifiedArr[i];
      const pk = newItem.id || newItem.month || '';
      const oldItem = oldMap.get(pk);
      
      const cleanNew = { ...newItem, version: undefined, updatedAt: undefined, updatedBy: undefined };
      const cleanOld = oldItem ? { ...oldItem, version: undefined, updatedAt: undefined, updatedBy: undefined } : null;
      
      if (!oldItem || JSON.stringify(cleanOld) !== JSON.stringify(cleanNew)) {
        modifiedArr[i] = {
          ...newItem,
          version: (oldItem?.version || 0) + 1,
          updatedAt: new Date().toISOString(),
          updatedBy: sessionUser
        };
        if (pk) idsToQueue.push(pk);
      }
    }
    
    // Check for physical deletions (items in oldArr not in newArr)
    for (const oldItem of oldArr) {
      const pk = oldItem.id || oldItem.month || '';
      if (!newMap.has(pk)) {
        const deletedItem = {
          ...oldItem,
          deleted: 1, // Soft delete
          version: (oldItem.version || 0) + 1,
          updatedAt: new Date().toISOString(),
          updatedBy: sessionUser
        };
        modifiedArr.push(deletedItem);
        if (pk) idsToQueue.push(pk);
      }
    }
    
    return { modifiedArr, idsToQueue };
  };

  const resetPersonPassword = async (personId: string, newPassword?: string) => {
    if (!db) return;
    const plain = newPassword && newPassword.trim() ? newPassword.trim() : generateTemporaryPassword();
    rememberTemporaryPassword(personId, plain);
    const hashed = await hashPassword(plain);
    const newPeople = db.people.map(p => {
      if (p.id === personId) {
        return { ...p, password: hashed, passwordChanged: false };
      }
      return p;
    });
    updateDatabase({ ...db, people: newPeople });
    alert(`Nova senha temporária: ${plain}\n\nAnote ou envie agora: ela não poderá ser consultada depois.`);
  };

  // ⚠️ SISTEMA DE SINCRONIZAÇÃO FINALIZADO v5.8.0 — Não alterar version/updatedAt
  const updatePeople = (newPeople: Person[]) => {
    if (!db) return;
    
    const changedIds: string[] = [];
    let logMessage = '';
    
    // Não normalizar todos os cadastros ao editar uma pessoa.
    // O array recebido já contém exatamente o estado escolhido pelo usuário.
    const processedPeople = newPeople;
    
    processedPeople.forEach(p => {
      const oldP = db.people.find(op => op.id === p.id);
      if (!oldP) {
        changedIds.push(p.id);
        logMessage = `Cadastrou: ${p.name} (Cargo: ${p.role} | Depto: ${p.department.split(' ')[0]})`;
      } else if (JSON.stringify(oldP) !== JSON.stringify(p)) {
        changedIds.push(p.id);
        if (oldP.deleted !== p.deleted) {
          logMessage = p.deleted ? `Apagou (Lixeira) o cadastro de ${p.name}` : `Restaurou o cadastro de ${p.name}`;
        } else {
          const changes = [];
          if (oldP.name !== p.name) changes.push(`Nome para "${p.name}"`);
          if (oldP.role !== p.role) changes.push(`Cargo para "${p.role}"`);
          if (oldP.department !== p.department) changes.push(`Depto para "${p.department.split(' ')[0]}"`);
          if (oldP.phone !== p.phone) changes.push(`Telefone para "${p.phone}"`);
          if (oldP.status !== p.status) changes.push(`Status para "${p.status}"`);
          if (oldP.baptized !== p.baptized) changes.push(`Batismo`);
          if (oldP.address !== p.address) changes.push(`Endereço`);
          
          if (changes.length > 0) {
            logMessage = `Atualizou ${oldP.name}: ${changes.join(', ')}`;
          } else if (oldP.loginCount === p.loginCount && oldP.timeOnlineSeconds === p.timeOnlineSeconds) {
            logMessage = `Atualizou detalhes avançados do membro ${p.name}`;
          }
        }
      }
    });

    // Apply version control to changed items (increment version, set updatedAt/updatedBy)
    const versionedPeople = processedPeople.map(p => {
      if (changedIds.includes(p.id)) {
        const oldP = db.people.find(op => op.id === p.id);
        return {
          ...p,
          version: (oldP?.version || 0) + 1,
          updatedAt: new Date().toISOString(),
          updatedBy: session?.personId || 'unknown'
        };
      }
      return p;
    });

    if (changedIds.length > 0) {
      if (logMessage && session) {
        updateDatabase({ ...db, people: versionedPeople }, true, false, logMessage);
      } else {
        updateDatabase({ ...db, people: versionedPeople });
      }
    }
  };

  // ⚠️ SISTEMA DE SINCRONIZAÇÃO FINALIZADO v5.8.0 — Não alterar version/updatedAt
  const updateDepartments = (newDepts: Department[]) => {
    if (!db) return;
    const oldDepts = db.departments || [];
    const changed = newDepts.filter(d => {
      const old = oldDepts.find(o => o.id === d.id);
      return !old || JSON.stringify(old) !== JSON.stringify(d);
    });
    const versionedDepts = newDepts.map(d => {
      if (changed.find(c => c.id === d.id)) {
        const old = oldDepts.find(o => o.id === d.id);
        return {
          ...d,
          version: (old?.version || 0) + 1,
          updatedAt: new Date().toISOString(),
          updatedBy: session?.personId || 'unknown'
        };
      }
      return d;
    });
    if (changed.length > 0 && session) {
      updateDatabase({ ...db, departments: versionedDepts }, true, false, `Atualizou departamentos: ${changed.map(d => d.deleted ? `Excluiu "${d.name}"` : `Modificou "${d.name}"`).join(', ')}`);
    } else {
      updateDatabase({ ...db, departments: versionedDepts });
    }
  };

  // ⚠️ SISTEMA DE SINCRONIZAÇÃO FINALIZADO v5.8.0 — Não alterar version/updatedAt
  const updateAttendances = (newAttendances: AttendanceRecord[]) => {
    if (!db) return;
    const oldAtts = db.attendances || [];
    const versionedAtts = newAttendances.map(a => {
      const old = oldAtts.find(o => o.id === a.id);
      if (!old || JSON.stringify(old) !== JSON.stringify(a)) {
        return {
          ...a,
          version: (old?.version || 0) + 1,
          updatedAt: new Date().toISOString(),
          updatedBy: session?.personId || 'unknown'
        };
      }
      return a;
    });

    const changedAttendances = versionedAtts.filter(att => {
      const old = oldAtts.find(item => item.id === att.id);
      return !old || JSON.stringify(old) !== JSON.stringify(att);
    });

    // Uma única entrada de auditoria por chamada. Cada clique atualiza a mesma
    // linha (id determinístico), em vez de criar uma linha para cada presença.
    let consolidatedLogs = [...(db.activityLogs || [])];
    if (session) {
      const now = new Date().toISOString();
      changedAttendances.forEach(att => {
        const auditId = `audit-attendance-${att.id}`;
        const previousLog = consolidatedLogs.find(log => log.id === auditId);
        const [year, month, day] = String(att.date || '').split('-');
        const formattedDate = year && month && day ? `${day}/${month}/${year}` : att.date;
        const action = att.deleted
          ? `Excluiu chamada — ${att.department} — ${formattedDate}`
          : `Atualizou chamada — ${att.department} — ${formattedDate}`;
        const summary: ActivityLog = {
          id: auditId,
          recordedBy: session.personId || session.code,
          recordedByName: session.name,
          recordedByRole: session.role,
          action,
          details: att.deleted
            ? `${att.type || 'Culto'} • chamada removida`
            : `${att.type || 'Culto'} • ${(att.presentIds || []).length} presentes`,
          timestamp: now,
          version: (previousLog?.version || 0) + 1,
          updatedAt: now,
          updatedBy: session.personId || session.code,
        };
        consolidatedLogs = [summary, ...consolidatedLogs.filter(log => log.id !== auditId)];
      });
    }

    // isInteraction=false impede o log genérico "1 presença" a cada clique.
    updateDatabase({ ...db, attendances: versionedAtts, activityLogs: consolidatedLogs }, false);
  };

  // ⚠️ SISTEMA DE SINCRONIZAÇÃO FINALIZADO v5.8.0 — Não alterar version/updatedAt
  const updateGoals = (newGoals: MonthlyGoal[]) => {
    if (!db) return;
    const oldGoals = db.goals || [];
    const versionedGoals = newGoals.map(g => {
      const old = oldGoals.find(o => o.month === g.month);
      if (!old || JSON.stringify(old) !== JSON.stringify(g)) {
        return {
          ...g,
          version: (old?.version || 0) + 1,
          updatedAt: new Date().toISOString(),
          updatedBy: session?.personId || 'unknown'
        };
      }
      return g;
    });
    if (session) {
      updateDatabase({ ...db, goals: versionedGoals }, true, false, `Atualizou metas mensais (${newGoals.length} registros)`);
    } else {
      updateDatabase({ ...db, goals: versionedGoals });
    }
  };

  // ⚠️ SISTEMA DE SINCRONIZAÇÃO FINALIZADO v5.8.0 — Não alterar version/updatedAt
  const updatePastoralLogs = (newLogs: PastoralLog[]) => {
    if (!db) return;
    const oldLogs = db.pastoralLogs || [];
    const versionedLogs = newLogs.map(l => {
      const old = oldLogs.find(o => o.id === l.id);
      if (!old || JSON.stringify(old) !== JSON.stringify(l)) {
        return {
          ...l,
          version: (old?.version || 0) + 1,
          updatedAt: new Date().toISOString(),
          updatedBy: session?.personId || 'unknown'
        };
      }
      return l;
    });
    updateDatabase({ ...db, pastoralLogs: versionedLogs });
  };

  // ⚠️ SISTEMA DE SINCRONIZAÇÃO FINALIZADO v5.8.0 — Não alterar version/updatedAt
  const updateWeeklyMissions = (newWeeklyMissions: WeeklyMission[]) => {
    if (!db) return;
    const oldMissions = db.weeklyMissions || [];
    const versionedMissions = newWeeklyMissions.map(m => {
      const old = oldMissions.find(o => o.id === m.id);
      if (!old || JSON.stringify(old) !== JSON.stringify(m)) {
        return {
          ...m,
          version: (old?.version || 0) + 1,
          updatedAt: new Date().toISOString(),
          updatedBy: session?.personId || 'unknown'
        };
      }
      return m;
    });
    if (session) {
      const pending = versionedMissions.filter(m => m.sentIds.length < m.targetCount).length;
      const completed = versionedMissions.filter(m => m.sentIds.length >= m.targetCount).length;
      updateDatabase({ ...db, weeklyMissions: versionedMissions }, true, false, `Atualizou missões semanais (${completed} concluídas, ${pending} pendentes)`);
    } else {
      updateDatabase({ ...db, weeklyMissions: versionedMissions });
    }
  };

  // ⚠️ SISTEMA DE SINCRONIZAÇÃO FINALIZADO v5.8.0 — Não alterar version/updatedAt
  const updateMessageHistory = (newHistory: Message[]) => {
    if (!db) return;
    const oldHistory = db.messageHistory || [];
    const versionedHistory = newHistory.map(h => {
      const old = oldHistory.find(o => o.id === h.id);
      if (!old || JSON.stringify(old) !== JSON.stringify(h)) {
        return {
          ...h,
          version: (old?.version || 0) + 1,
          updatedAt: new Date().toISOString(),
          updatedBy: session?.personId || 'unknown'
        };
      }
      return h;
    });
    updateDatabase({ ...db, messageHistory: versionedHistory });
  };

  // ⚠️ SISTEMA DE SINCRONIZAÇÃO FINALIZADO v5.8.0 — Não alterar version/updatedAt
  const updateChurchEvents = (newEvents: ChurchEvent[]) => {
    if (!db) return;
    const oldEvents = db.events || [];
    const versionedEvents = newEvents.map(e => {
      const old = oldEvents.find(o => o.id === e.id);
      if (!old || JSON.stringify(old) !== JSON.stringify(e)) {
        return {
          ...e,
          version: (old?.version || 0) + 1,
          updatedAt: new Date().toISOString(),
          updatedBy: session?.personId || 'unknown'
        };
      }
      return e;
    });
    if (session) {
      const now = new Date().toISOString();
      const oldMap = new Map(oldEvents.map(e => [e.id, e]));
      const eventLogs: ActivityLog[] = [];
      versionedEvents.forEach(e => {
        const old = oldMap.get(e.id);
        if (!old) {
          eventLogs.push({ id: 'log-' + generateUUID(), recordedBy: session.personId || session.code, recordedByName: session.name, recordedByRole: session.role, action: `Adicionou evento: ${e.title}`, details: `${e.date}${e.department ? ` • ${e.department}` : ''}`, timestamp: now });
        } else if (JSON.stringify(old) !== JSON.stringify(e)) {
          const action = e.deleted && !old.deleted ? `Excluiu evento: ${e.title}` : `Atualizou evento: ${e.title}`;
          eventLogs.push({ id: 'log-' + generateUUID(), recordedBy: session.personId || session.code, recordedByName: session.name, recordedByRole: session.role, action, details: `${e.date}${e.department ? ` • ${e.department}` : ''}`, timestamp: now });
        }
      });
      updateDatabase({ ...db, events: versionedEvents, activityLogs: [...eventLogs, ...(db.activityLogs || [])] }, true);
    } else {
      updateDatabase({ ...db, events: versionedEvents });
    }
  };

  const handleHardDeleteDept = (id: string, name: string) => {
    if (!db) return;
    // Move all people in this dept to empty string and soft-delete the dept
    const newPeople = db.people.map(p => {
      const isPrimary = p.department === name;
      const hasExtra = p.departments?.some(d => d.department === name);
      if (!isPrimary && !hasExtra) return p;
      return {
        ...p,
        department: isPrimary ? '' : p.department,
        departments: p.departments?.filter(d => d.department !== name) || []
      };
    });
    const newDepts = db.departments.map(d =>
      d.id === id ? { ...d, deleted: true } : d
    );
    updateDatabase({ ...db, departments: newDepts, people: newPeople });
  };

  const downloadAuditBackup = () => {
    if (!db) return;
    const now = new Date();
    const activities = db.activityLogs || [];
    const activityRows = activities.map(log => `
        <tr>
          <td>${log.timestamp}</td>
          <td>${log.recordedByName} (${log.recordedBy})</td>
          <td>${log.action}</td>
        </tr>
      `).join('');
    const htmlContent = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<title>Relatório de Auditoria Multiplica PLUS</title>
<style>
  body { font-family: Arial, sans-serif; color: #1f2937; }
  h1, h2 { color: #d94f00; }
  table { border-collapse: collapse; width: 100%; margin-bottom: 1rem; }
  th, td { border: 1px solid #9ca3af; padding: 0.5rem; text-align: left; }
  th { background: #e0e7ff; }
  pre { background: #f3f4f6; padding: 0.75rem; border-radius: 8px; overflow-x: auto; }
</style>
</head>
<body>
  <h1>Relatório de Auditoria - Multiplica PLUS</h1>
  <p>Exportado em ${now.toLocaleString('pt-BR')}</p>
  <h2>Histórico de Atividades</h2>
  <table>
    <thead>
      <tr>
        <th>Timestamp</th>
        <th>Usuário</th>
        <th>Ação</th>
      </tr>
    </thead>
    <tbody>
      ${activityRows || '<tr><td colspan="3">Nenhum registro de auditoria encontrado.</td></tr>'}
    </tbody>
  </table>
  <h2>Resumo do Banco</h2>
  <p>Pessoas cadastradas: ${db.people.length}</p>
  <p>Departamentos: ${db.departments.length}</p>
  <p>Presenças registradas: ${db.attendances.length}</p>
  <p>Metas mensais: ${db.goals.length}</p>
  <p>Registros pastorais: ${db.pastoralLogs.length}</p>
  <h2>Backup completo</h2>
  <pre>${JSON.stringify(db, null, 2).replace(/</g, '&lt;').replace(/>/g, '&gt;')}</pre>
</body>
</html>`;
    const blob = new Blob([htmlContent], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `multiplica_plus_audit_report_${now.toISOString().replace(/[:.]/g, '-')}.doc`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleSwitchSessionDepartment = async (newDepartment: string | undefined) => {
    if (!session) return;
    const previousDepartment = session.department;
    const isRestrictedRole = session.role === 'Líder' || session.role === 'Multiplicador';

    // 8.2.2 — multi-departamento seguro: para Líder/Multiplicador, a troca
    // precisa ser validada também no Supabase. Assim snapshot/push passam a
    // usar o departamento realmente selecionado, não apenas o principal.
    if (isRestrictedRole) {
      try {
        const result = await apiSwitchDepartment(newDepartment);
        if (!result?.ok) throw new Error(result?.error || 'DEPARTMENT_SWITCH_FAILED');
      } catch (error) {
        console.warn('[8.2.2] Troca de departamento recusada pelo servidor:', error);
        alert('Não foi possível trocar de departamento. O acesso foi mantido no departamento anterior.');
        if (previousDepartment !== session.department) {
          const restored = { ...session, department: previousDepartment || undefined };
          setSession(restored);
          localStorage.setItem('multiplica_plus_session', JSON.stringify(restored));
        }
        return;
      }
    }

    const updatedSession = { ...session, department: newDepartment || undefined };
    setSession(updatedSession);
    localStorage.setItem('multiplica_plus_session', JSON.stringify(updatedSession));
    restoreOfficialIndicators(replicaScopeKey(updatedSession));
    indicatorsRetryAtRef.current = 0;

    // Para perfis restritos, baixa snapshot completo do departamento recém
    // autorizado. Não altera Outbox/ACK/Realtime; apenas muda o contexto da sessão.
    if (isRestrictedRole && loadFromServerRef.current) {
      try { await loadFromServerRef.current(); }
      catch (error) { console.warn('[8.2.2] Departamento trocado; snapshot será atualizado pelo Realtime/pull:', error); }
    }
  };

  const handleLogout = () => {
    storeOfficialIndicators(null);
    void apiLogout();
    setSession(null);
    localStorage.removeItem('multiplica_plus_session');
    setVersionSyncReady(false);
    setHasInitialServerSnapshot(false);
    initialSnapshotLoadedRef.current = false;
    versionLifecycleStartedRef.current = false;
  };

  const triggerManualSync = async () => {
    if (!navigator.onLine) {
      alert('Você está offline. Conecte-se à internet para sincronizar.');
      return;
    }
    if (!db || pushInProgressRef.current) return;
    if (getSyncQueue().length > 0) await runPendingPushRef.current();
    if (loadFromServerRef.current) await loadFromServerRef.current();
    lastPushTimeRef.current = Date.now();
  };

  const handleLogin = (userSession: UserSession) => {
    setSession(userSession);
    localStorage.setItem('multiplica_plus_session', JSON.stringify(userSession));
    window.dispatchEvent(new CustomEvent('multiplica:boas-vindas', { detail: { name: userSession.name } }));
    setCurrentView('inicio');

    if (!dbRef.current) return;

    const scopeKey = replicaScopeKey(userSession);
    restoreOfficialIndicators(scopeKey);
    indicatorsRetryAtRef.current = 0;
    if (getReplicaMeta() && getReplicaMeta()!.scopeKey !== scopeKey) {
      // Outra conta usou este aparelho: a fila dela fica guardada, mas os dados
      // dela não aparecem para quem entrou. A cópia certa vem a seguir.
      const clean = emptyReplicaFor(dbRef.current, userSession.personId);
      // Sem identidade até o próximo snapshot: se a conta anterior voltar antes
      // dele, uma cópia vazia não pode passar por completa.
      setReplicaMeta(null);
      dbRef.current = clean;
      setDb(clean);
    }

    // Registrar log de auditoria para o login
    const logEntry: ActivityLog = {
      id: 'log-login-' + generateUUID(),
      recordedBy: userSession.personId,
      recordedByName: userSession.name,
      recordedByRole: userSession.role,
      action: 'Realizou login',
      details: `O usuário ${userSession.name} realizou login no sistema.`,
      timestamp: new Date().toISOString()
    };

    // Incrementar o loginCount do usuário
    const updatedPeople = dbRef.current.people.map(p => {
      if (p.id === userSession.personId) {
        return {
          ...p,
          loginCount: (p.loginCount || 0) + 1,
          version: (p.version || 0) + 1,
          updatedAt: new Date().toISOString(),
          updatedBy: userSession.personId
        };
      }
      return p;
    });

    const newLogs = [logEntry, ...(dbRef.current.activityLogs || [])];
    updateDatabase({ ...dbRef.current, people: updatedPeople, activityLogs: newLogs }, false);
  };
  const renderSyncIndicator = () => {
    // Bolinha de status: 🔴 offline | 🟠 sincronizando | 🟢 sincronizado
    const color = !isOnline ? '#ef4444' : isSyncing ? '#f97316' : '#22c55e';
    const tooltip = !isOnline ? 'Offline' : isSyncing ? 'Sincronizando...' : `Sincronizado (Rev. ${serverRevision || '—'})`;
    return (
      <div title={tooltip} onClick={triggerManualSync} style={{
        width: '12px', height: '12px', borderRadius: '50%', background: color,
        boxShadow: `0 0 6px ${color}`, cursor: 'pointer',
        transition: 'background 0.4s ease, box-shadow 0.4s ease'
      }} />
    );
  };

  const resetAllData = async () => {
    if (!db) return;
    if (window.confirm('Atenção: Isso limpará todo o histórico de presenças, contatos pastorais e cadastros locais. Deseja continuar?')) {
      const resetDB: AppDatabase = {
        people: db.people.filter(p => p.role !== 'Membro'), // Keep staff/leaders
        departments: db.departments,
        attendances: [],
        goals: db.goals,
        pastoralLogs: []
      };
      updateDatabase(resetDB);
      alert('Dados redefinidos com sucesso.');
    }
  };

  if (!db) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(255, 255, 255, 0.05)',
        color: 'var(--power-orange)',
        fontSize: '1.2rem',
        fontWeight: 'bold',
        fontFamily: 'sans-serif'
      }}>
        Inicializando o Multiplica PLUS...
      </div>
    );
  }

  if (!session) {
    return <LoginView db={db} onLogin={handleLogin} />;
  }

  if (!versionSyncReady) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '1.25rem', background: 'linear-gradient(145deg, #07172b 0%, #102a4f 100%)', color: '#fff' }}>
        <div role="status" aria-live="polite" style={{ width: 'min(480px, 100%)', padding: '1.6rem', borderRadius: '20px', background: 'rgba(255,255,255,0.09)', border: '1px solid rgba(255,255,255,0.18)', textAlign: 'center', boxShadow: '0 22px 60px rgba(0,0,0,0.3)' }}>
          {isOnline
            ? <RefreshCw size={34} aria-hidden="true" style={{ color: '#f59e0b', animation: 'spin 1.2s linear infinite', marginBottom: '0.8rem' }} />
            : <CloudOff size={34} aria-hidden="true" style={{ color: '#f59e0b', marginBottom: '0.8rem' }} />}
          <h1 style={{ fontSize: '1.3rem', margin: '0 0 0.55rem' }}>Atualização segura {APP_VERSION}</h1>
          <p style={{ margin: 0, color: 'rgba(255,255,255,0.8)', lineHeight: 1.6 }}>
            {versionNotice?.text || 'Preparando o banco oficial do Supabase.'}
          </p>
          <p style={{ margin: '1rem 0 0', fontSize: '0.78rem', color: 'rgba(255,255,255,0.58)' }}>
            {isOnline
              ? 'Não feche o aplicativo durante esta primeira conferência.'
              : 'A primeira abertura desta versão precisa de internet. Nenhum dado antigo será enviado.'}
          </p>
        </div>
      </div>
    );
  }

  if (session && isOnline && !hasInitialServerSnapshot) {
    return (
      <div style={{
        minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '1.25rem',
        background: 'linear-gradient(145deg, #07172b 0%, #102a4f 100%)', color: '#fff'
      }}>
        <div role="status" aria-live="polite" style={{
          width: 'min(440px, 100%)', padding: '1.5rem', borderRadius: '18px',
          background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.16)',
          boxShadow: '0 20px 50px rgba(0,0,0,0.24)', textAlign: 'center'
        }}>
          <RefreshCw size={30} aria-hidden="true" style={{ color: '#f59e0b', animation: 'spin 1.2s linear infinite', marginBottom: '0.75rem' }} />
          <h1 style={{ fontSize: '1.25rem', margin: '0 0 0.5rem' }}>Validando o banco do Supabase</h1>
          <p style={{ margin: '0 0 1rem', color: 'rgba(255,255,255,0.76)', lineHeight: 1.55 }}>
            Enviando pendências e carregando o snapshot oficial do Supabase antes de abrir as telas.
          </p>
          <div style={{ display: 'flex', gap: '0.65rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button className="btn btn-primary btn-small" onClick={() => loadFromServerRef.current?.()}>
              Tentar novamente
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Navigation Items
  const menuItems = [
    { id: 'inicio', label: 'Início', icon: <LayoutDashboard size={20} /> },
    { id: 'dashboard', label: 'Painel geral', icon: <LayoutDashboard size={20} /> },
    { id: 'tutorial', label: 'Ajuda e tutorial', icon: <BookOpen size={20} /> },
    { id: 'agenda', label: 'Agenda', icon: <Calendar size={20} /> },
    { id: 'membros', label: 'Membros', icon: <Users size={20} /> },
    { id: 'presenca', label: 'Chamadas', icon: <Calendar size={20} /> },
    { id: 'aniversariantes', label: 'Aniversariantes', icon: <Cake size={20} /> },
    { id: 'central-cuidados', label: 'Central de cuidados', icon: <HeartHandshake size={20}/> },
    { id: 'relatorio-cuidado', label: 'Relatório para equipe', icon: <CareIcon size={20}/> },
    { id: 'administracao', label: 'Administração pastoral', icon: <ShieldCheck size={20}/> },
    { id: 'controle-chamadas', label: 'Central de pendências', icon: <ClipboardCheck size={20}/> },
    { id: 'ranking-departamentos', label: 'Ranking departamental', icon: <RankIcon size={20}/> },
    { id: 'radar', label: 'Radar pastoral', icon: <AlertTriangle size={20} />, badge: true },
    { id: 'departamentos', label: 'Departamentos', icon: <Network size={20} /> },
    { id: 'missoes-especiais', label: 'Missões Especiais', icon: <Sparkles size={20} /> },
    { id: 'relatorios', label: 'Relatórios', icon: <BarChart3 size={20} /> },
    { id: 'configuracoes', label: 'Configurações', icon: <Settings size={20} /> },
  ];

  const filteredMenuItems = menuItems.filter(({id}) => {
    if (!activeSession) return false;
    if (canReviewCalls(activeSession)) return true;
    if (['inicio','agenda','tutorial','configuracoes'].includes(id)) return true;
    if (!activeSession.department || !['Líder','Multiplicador'].includes(activeSession.role)) return false;
    if (['dashboard','presenca','membros','aniversariantes'].includes(id)) return true;
    return activeSession.role === 'Líder' &&
      ['departamentos','radar','central-cuidados','relatorio-cuidado','relatorios','missoes-especiais'].includes(id);
  });
  const mobileIds = ['inicio','presenca','central-cuidados','membros'];
  const mobileItems = mobileIds.map(id=>filteredMenuItems.find(item=>item.id===id)).filter(Boolean);
  const currentPage = filteredMenuItems.find(item => item.id === currentView)?.id || 'inicio';

  // Admin Operations: Force Pull and Force Push
  const forcePullFromServer = async () => {
    if (!window.confirm("Atenção: isso irá baixar todos os dados oficiais do Supabase e substituir o cache local atual. Deseja continuar?")) return;
    if (!navigator.onLine) {
      alert("Você está offline. Conecte-se à internet para puxar os dados da nuvem.");
      return;
    }
    const hadPending = getSyncQueue().length > 0;
    if (hadPending) {
      alert('Este aparelho possui alteração offline pendente. Sincronize antes de substituir o cache pelo Supabase.');
      return;
    }
    setIsSyncing(true);
    try {
      const cloudData = await apiGetData();
      if (!cloudData || cloudData.error) throw new Error(cloudData?.error || 'Dados inválidos');
      const { database: finalDB } = await adoptFullSnapshot(cloudData, 'pedido-do-usuario');
      setDb(finalDB);
      dbRef.current = finalDB;
      saveDB(finalDB);
      refreshPendingFlag();
      const confirmedRevision = Number(cloudData.server_revision || 0);
      setServerRevision(confirmedRevision);
      serverRevisionRef.current = confirmedRevision;
      localStorage.setItem('pm_server_revision', String(confirmedRevision));
      initialSnapshotLoadedRef.current = true;
      setHasInitialServerSnapshot(true);
      const syncedAt = new Date().toISOString();
      setLastSyncedAt(syncedAt);
      setSyncConnectionError(false);
      localStorage.setItem('pm_last_synced_at', syncedAt);
      const activeCount = finalDB.people.filter(p => p.status === 'Ativo' && !p.deleted).length;
      alert(`Cache substituído pelo Supabase com sucesso. Membros ativos: ${activeCount}. Revisão: ${confirmedRevision}.`);
    } catch (e: any) {
      console.error(e);
      alert('Erro ao buscar os dados oficiais do Supabase: ' + (e?.message || 'falha de conexão'));
    } finally {
      setIsSyncing(false);
    }
  };

  /** Conferência segura: não limpa fila nem cache; compara e corrige a cópia. */
  const verifyWithServer = async () => {
    if (!navigator.onLine) { alert('Sem conexão. A conferência precisa de internet.'); return; }
    fullRequestedRef.current = true;
    await loadFromServerRef.current?.();
  };

  const settleConflict = (operationId: string, choice: 'local' | 'servidor') => {
    settleSyncConflict(operationId, choice);
    // A tela volta ao valor oficial (ou mantém o local pendente) na conferência.
    fullRequestedRef.current = true;
    refreshPendingFlag();
    void loadFromServerRef.current?.();
  };

  const forcePushToServer = async () => {
    if (!navigator.onLine) {
      alert('Você está offline. Conecte-se à internet para enviar dados.');
      return;
    }
    if (getSyncQueue().length === 0) {
      alert('Não há alterações offline pendentes. O aparelho já está seguindo o Supabase.');
      if (loadFromServerRef.current) await loadFromServerRef.current();
      return;
    }
    if (!window.confirm('Enviar somente as alterações identificadas na fila offline e depois baixar o banco oficial do Supabase?')) return;
    await runPendingPush();
    if (getSyncQueue().length === 0) alert('Pendências confirmadas. O snapshot oficial do Supabase foi aplicado.');
  };


  const renderView = () => {
    // If no session, always show LoginView
    if (!activeSession) {
      return <LoginView db={db} onLogin={setSession} />;
    }
    
    switch (currentPage) {
      case 'administracao':
        return <AdminCenter db={db} session={activeSession} onNavigate={handleNavigate}
          responsibilities={responsibilities} onResponsibilities={setResponsibilities}/>;
      case 'controle-chamadas':
        return <CallOverview db={db} session={activeSession} responsibilities={responsibilities}
          followups={followups} onFollowup={entry=>setFollowups(prev=>[entry,...prev])}/>;
      case 'ranking-departamentos':
        return <DepartmentRanking db={db} session={activeSession}/>;
      case 'central-cuidados':
        return <CareCenter db={db} session={activeSession} onReport={()=>handleNavigate('relatorio-cuidado')} onRadar={()=>handleNavigate('radar')}/>;
      case 'relatorio-cuidado':
        return <CareReport db={db} session={activeSession}/>;
      case 'inicio':
        return <PortalHome95 db={db} session={activeSession} allowed={filteredMenuItems.map(item => item.id)} onNavigate={handleNavigate} />;
      case 'dashboard':
        return <DashboardView db={db} session={activeSession} onNavigate={handleNavigate} onOpenQuickAdd={() => setQuickAddModal({ open: true, type: 'membro' })} onUpdateDatabase={updateDatabase} onChangeDepartment={handleSwitchSessionDepartment} />;
      case 'tutorial':
        return <TutorialView session={activeSession} onNavigate={handleNavigate} allowed={filteredMenuItems.map(item=>item.id)} complete={lessons} setComplete={setLessons} />;
      case 'agenda':
        return <AgendaView db={db} session={activeSession} onUpdateDatabase={updateDatabase} />;
      case 'membros':
        return <PeopleListView db={db} session={activeSession} onUpdatePeople={updatePeople} onResetPassword={resetPersonPassword} initialDepartmentFilter={targetDepartmentFilter} onChangeDepartment={handleSwitchSessionDepartment} />;
      case 'presenca':
        return <AttendanceView db={db} session={activeSession} onUpdateAttendances={updateAttendances} onUpdatePeople={updatePeople} initialDepartmentFilter={targetDepartmentFilter} />;
      case 'radar':
        if (!advancedRadar) return <SimpleRadar db={db} session={activeSession}
          onReport={()=>handleNavigate('relatorio-cuidado')} onAdvanced={()=>setAdvancedRadar(true)}/>;
        return <><button type="button" className="btn btn-secondary" onClick={()=>setAdvancedRadar(false)}>Voltar ao radar simples</button>
          <RadarView db={db} session={activeSession} onUpdatePastoralLogs={updatePastoralLogs} /></>;
      case 'missoes-especiais':
        return <SpecialMissionsView db={db} session={activeSession} onUpdateDatabase={updateDatabase} />;
      case 'departamentos':
        return <DepartmentsView db={db} session={activeSession} onUpdateDepts={updateDepartments} onHardDeleteDept={handleHardDeleteDept} onNavigate={handleNavigate} />;
      case 'relatorios':
        return <ReportsView db={db} session={activeSession} />;
      case 'aniversariantes':
        return <BirthdaysView db={db} session={activeSession} />;
      case 'configuracoes':
        return <>
          <section className="glass-card mp95-panel">
            <span className="mp85-eyebrow">MEU PERFIL</span>
            <h2>{activeSession.name}</h2><p>{activeSession.role} · {activeSession.department || 'IEAD-JOTA'}</p>
            <div style={{display:'flex',gap:10,flexWrap:'wrap'}}>
              <button type="button" className="btn btn-secondary" onClick={handleToggleTheme}>Usar tema {theme === 'dark' ? 'claro' : 'escuro'}</button>
              <button type="button" className="btn btn-secondary" aria-pressed={compact} onClick={()=>setCompact(v=>!v)}>Modo compacto</button>
            </div>
          </section>
          <SyncPanel/>
          {canReviewCalls(activeSession) && (
          <SettingsView
            db={db}
            session={activeSession}
            onResetData={resetAllData}
            onUpdateGoals={updateGoals}
            onUpdateDatabase={updateDatabase}
            onForcePull={forcePullFromServer}
            onForcePush={forcePushToServer}
          />)}
        </>;
      default:
        return <DashboardView db={db} session={activeSession} onNavigate={handleNavigate} onOpenQuickAdd={() => setQuickAddModal({ open: true, type: 'membro' })} onUpdateDatabase={updateDatabase} onChangeDepartment={handleSwitchSessionDepartment} />;
    }
  };

  // Quick Add handler inside FAB Modal
  const handleQuickAddSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const nome = fd.get('name') as string;
    const phone = fd.get('phone') as string;
    const isRestrictedDept = activeSession && (activeSession.role === 'Líder' || activeSession.role === 'Multiplicador');
    const department = isRestrictedDept ? (activeSession?.department || '') : (fd.get('department') as string);
    const role = activeSession?.role === 'Multiplicador' ? 'Membro' : (fd.get('role') as any);
    const address = fd.get('address') as string;
    const observations = fd.get('observations') as string;

    if (quickAddModal.type === 'membro') {
      if (!nome) return;
      
      const generateUsername = (r: string, n: string): string => {
        const clean = n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().trim();
        const parts = clean.split(/\s+/);
        const first = parts[0] || '';
        const last = parts.length > 1 ? parts[parts.length - 1] : '';
        const prefix = r === 'Líder' ? 'LIDER' : r === 'Multiplicador' ? 'MULT' : r === 'Pastor' ? 'PASTOR' : r === 'Secretaria Geral' ? 'SEC' : 'USER';
        return last ? `${prefix}_${first}.${last}` : `${prefix}_${first}`;
      };

      const newPersonId = 'p_' + generateUUID();
      const temporaryPassword = generateTemporaryPassword();
      const newPerson: Person = {
        id: newPersonId,
        name: nome.trim(),
        phone: phone ? phone.replace(/\D/g, '') : '',
        department: department,
        role: role,
        startDate: getLocalDateISO(),
        status: 'Ativo',
        createdAt: getLocalDateISO(),
        address: address ? address.trim() : '',
        observations: observations ? observations.trim() : '',
        ...(role !== 'Membro' ? {
          username: generateUsername(role, nome),
          password: await hashPassword(temporaryPassword),
          passwordChanged: false
        } : {})
      };
      updatePeople([...db.people, newPerson]);
      if (role !== 'Membro') {
        rememberTemporaryPassword(newPersonId, temporaryPassword);
        alert(`Acesso criado.\nUsuário: ${newPerson.username}\nSenha temporária: ${temporaryPassword}\n\nAnote ou envie agora: ela não poderá ser consultada depois.`);
      }
    } else {
      if (!nome || !phone) return;
      const newDept: Department = {
        id: 'd_' + generateUUID(),
        name: nome.trim(),
        description: phone.trim() // Treat phone box as description for department
      };
      updateDepartments([...db.departments, newDept]);
    }

    setQuickAddModal({ open: false, type: 'membro' });
  };

  return (
    <div className={`app-container preview-demo-shell mp95-live-shell ${compact ? 'is-compact' : ''} ${sidebarCollapsed ? 'sidebar-collapsed is-collapsed' : ''}`}>
      <a className="skip-link" href="#main-content">Ir para o conteúdo principal</a>
      {versionNotice && (
        <div role="status" aria-live="polite" style={{
          position: 'fixed', top: '68px', left: '50%', transform: 'translateX(-50%)', zIndex: 10000,
          maxWidth: 'min(92vw, 720px)', padding: '0.48rem 0.85rem', borderRadius: '999px',
          fontSize: '0.76rem', fontWeight: 700, textAlign: 'center',
          color: versionNotice.kind === 'warning' ? '#7c2d12' : versionNotice.kind === 'ready' ? '#065f46' : '#1e3a8a',
          background: versionNotice.kind === 'warning' ? '#ffedd5' : versionNotice.kind === 'ready' ? '#d1fae5' : '#dbeafe',
          border: `1px solid ${versionNotice.kind === 'warning' ? '#fb923c' : versionNotice.kind === 'ready' ? '#34d399' : '#60a5fa'}`,
          boxShadow: '0 8px 24px rgba(15,23,42,0.14)'
        }}>
          {versionNotice.text}
        </div>
      )}
      <SyncIndicator status={currentSyncStatus} />
      {/* Animação spin movida para App.css */}
      <style>{`
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>

      {/* Force password change modal overlay */}
      {forcePasswordChange && (
        <div className="modal-overlay" style={{ background: 'rgba(15, 23, 42, 0.9)', backdropFilter: 'blur(8px)', zIndex: 9999 }}>
          <div className="modal-content" style={{ maxWidth: '400px', animation: 'slideUp 0.3s ease-out', border: '1px solid rgba(255,255,255,0.1)' }}>
            <div className="modal-header" style={{ borderBottom: 'none', paddingBottom: '0.5rem', textAlign: 'center' }}>
              <h3 style={{ fontSize: '1.25rem', background: 'var(--gradient-primary)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', width: '100%' }}>
                Alteração de Senha Obrigatória
              </h3>
            </div>
            <p style={{ fontSize: '0.875rem', color: 'var(--power-muted)', textAlign: 'center', marginBottom: '1.5rem' }}>
              Olá, <strong>{session?.name}</strong>! Este é seu primeiro acesso com a senha temporária. Por favor, defina uma nova senha segura para continuar.
            </p>
            <form onSubmit={(e) => {
              e.preventDefault();
              if (!newPassword || newPassword.trim().length < 6) {
                setPwdError('A senha deve ter pelo menos 6 caracteres.');
                return;
              }
              if (!db || !session) return;
              (async () => {
                const hashed = await hashPassword(newPassword.trim());
                const updatedPeople = db.people.map(p => {
                  if (p.id === session.personId) {
                    return { ...p, password: hashed, passwordChanged: true };
                  }
                  return p;
                });
                updatePeople(updatedPeople);
                setForcePasswordChange(false);
                setPwdError('');
                alert('Senha alterada com sucesso! Bem-vindo ao Multiplica PLUS.');
              })();
            }}>
              <div className="form-group">
                <label>Nova Senha</label>
                <input
                  type="password"
                  className="form-control"
                  placeholder="Defina sua nova senha"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
              {pwdError && (
                <p style={{ color: '#ef4444', fontSize: '0.75rem', marginTop: '0.5rem', fontWeight: 600 }}>
                  {pwdError}
                </p>
              )}
              <div style={{ marginTop: '2rem' }}>
                <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                  Confirmar Nova Senha
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Navegação e barra do Portal EBD */}
      <aside className="preview-demo-sidebar" aria-label="Navegação principal">
        <div className="preview-demo-brand">
          <img src="/logo.png" alt="Multiplica Plus" />
          {!sidebarCollapsed && <div><strong>Multiplica Plus</strong><small>Portal 9.5</small></div>}
        </div>
        <nav className="preview-demo-sidebar-list" aria-label="Áreas do aplicativo">
          {PORTAL_GROUPS.map(group => {
            const items = group.ids.map(id => filteredMenuItems.find(item => item.id === id)).filter(item => item !== undefined);
            if (!items.length) return null;
            return <section className="mp85-nav-group" key={group.label}>
              <h3>{group.label}</h3>
              {items.map(item => <button type="button" key={item.id}
                className={`preview-nav-item ${currentView === item.id ? 'active' : ''}`}
                onClick={() => handleNavigate(item.id)}
                aria-current={currentView === item.id ? 'page' : undefined}
                aria-label={item.label} title={item.label}>
                {item.icon}<span>{item.id === 'dashboard' ? 'Painel geral' : item.id === 'presenca' ? 'Chamadas' : item.label}</span>
                {item.badge && radarCount > 0 && <b className="mp95-nav-badge">{radarCount}</b>}
              </button>)}
            </section>;
          })}
        </nav>
        <div className="mp95-account">
          {!sidebarCollapsed && <div className="mp95-account-name"><strong>{session?.name}</strong><small>{activeSession?.role}</small></div>}
          <button type="button" onClick={handleLogout} title="Sair" aria-label="Sair"><LogOut size={17}/>{!sidebarCollapsed && 'Sair'}</button>
          {isAdmin && !sidebarCollapsed && <button type="button" onClick={downloadAuditBackup}>Baixar auditoria</button>}
        </div>
        <button type="button" className="preview-demo-collapse" onClick={() => setSidebarCollapsed(v => !v)}
          aria-label={sidebarCollapsed ? 'Expandir menu' : 'Recolher menu'}>
          {sidebarCollapsed ? <PanelLeftOpen size={18}/> : <PanelLeftClose size={18}/>}
          {!sidebarCollapsed && 'Recolher menu'}
        </button>
      </aside>

      <header className="preview-demo-topbar mp95-live-topbar">
        <div className="preview-demo-topbar-brand">
          <img src="/logo.png" alt="" />
          <div><strong>{menuItems.find(item => item.id === currentView)?.label || 'Início'}</strong>
            <small>Multiplica Plus · IEAD-JOTA</small></div>
        </div>
        <div className="mp95-header-tools">
          <span className="mp95-version" title={lastSyncedAt ? `Última resposta do banco: ${new Date(lastSyncedAt).toLocaleString('pt-BR')}` : 'Aguardando resposta do banco'}>{APP_VERSION} · {currentSyncStatus.label}</span>
          <details className="mp95-tools">
            <summary aria-label="Abrir controles do aplicativo"><MoreHorizontal size={21}/><span>Controles</span></summary>
            <div className="mp95-tools-panel">
              <strong>{session?.name} · {activeSession?.role}</strong>
              {!canUserSelectDepartment(activeSession, db) && <span>Departamento · {activeSession?.department || 'Geral'}</span>}
              {canUserSelectDepartment(activeSession, db) && <label>Departamento
                <select value={activeSession?.department || ''} onChange={e => handleSwitchSessionDepartment(e.target.value)}>
                  <option value="">GERAL</option>
                  {getUserAllowedDepartments(activeSession, db).map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </label>}
              <button type="button" onClick={handleToggleTheme}>{theme === 'dark' ? <Sun size={17}/> : <Moon size={17}/>} {theme === 'dark' ? 'Modo claro' : 'Modo escuro'}</button>
              <button type="button" onClick={e => { e.currentTarget.closest('details')?.removeAttribute('open'); setChatOpen(!chatOpen); }}><MessageCircle size={17}/> Chat ({onlineProfiles.length} online)</button>
              {(activeSession?.role === 'Pastor Admin' || activeSession?.role === 'Pastor' || activeSession?.role === 'Secretaria Geral') &&
                <button type="button" onClick={e => { e.currentTarget.closest('details')?.removeAttribute('open'); setQuickAddModal({open:true,type:'membro'}); }}><Plus size={17}/> Adicionar membro</button>}
              {(activeSession?.role === 'Pastor Admin' || activeSession?.role === 'Pastor') &&
                <button type="button" onClick={e => { e.currentTarget.closest('details')?.removeAttribute('open'); setQuickAddModal({open:true,type:'departamento'}); }}><Plus size={17}/> Adicionar departamento</button>}
              {isAdmin && <button type="button" onClick={downloadAuditBackup}>Baixar auditoria</button>}
              <button type="button" onClick={handleLogout}><LogOut size={17}/> Sair</button>
            </div>
          </details>
        </div>
      </header>

      {/* 3. Main View Area */}
      <main id="main-content" className={`main-content preview-demo-main ${currentView === 'inicio' ? 'mp85-home-host' : 'mp85-module'}`} tabIndex={-1}>
        {/* Recuperação individual: somente a sessão real do Jhonatan. Não altera a sincronização. */}
        {session && (session.personId === 'p_jhonatan' || (!session.personId && session.code.toUpperCase() === 'MULT_JHONATAN')) && session.department === 'Novo Alvorecer (Jovens)' && session.role === 'Líder' && (
          <div className="glass-card" style={{ marginBottom: '1rem', borderLeft: '4px solid #176448' }}>
            <strong>Recuperação dos dados deste aparelho</strong>
            <p style={{ margin: '0.5rem 0' }}>Exporte os registros locais para conferência. Não força sincronização nem altera os dados.</p>
            <a className="btn btn-secondary btn-small" href="/recuperacao-de-dados/jhonatan">Recuperar meus dados</a>
          </div>
        )}
        {/* Test Simulation Bar for Pastor Wagner */}
        {session?.code === 'PASTOR_WAGNER' && (
          <details className="mp95-test-tools"><summary>Visualização de perfis</summary>
          <div className="test-mode-bar">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span className="test-mode-badge">
                <Sparkles size={14} aria-hidden="true" /> Modo de Teste
              </span>
              <span>Olá, Pr. Wagner! Teste a visualização de outros perfis:</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span className="test-mode-label">Função:</span>
                <select 
                  value={emulatedRole || 'Pastor'} 
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'Pastor') {
                      setEmulatedRole(null);
                    } else {
                      setEmulatedRole(val as any);
                    }
                  }}
                  className="test-mode-select"
                >
                  <option value="Pastor">Pastor (Wagner)</option>
                  <option value="Pastor Admin">Pastor Admin</option>
                  <option value="Secretaria Geral">Secretaria Geral</option>
                  <option value="Líder">Líder de Departamento</option>
                  <option value="Multiplicador">Multiplicador</option>
                </select>
              </div>

              {/* Dept selector only for department-scoped roles (Líder / Multiplicador) */}
              {(emulatedRole === 'Líder' || emulatedRole === 'Multiplicador') && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span className="test-mode-label">Depto:</span>
                  <select 
                    value={emulatedDept} 
                    onChange={(e) => setEmulatedDept(e.target.value)}
                    className="test-mode-select"
                  >
                    {getVisibleDepartments(db).map(d => (
                      <option key={d.id} value={d.name}>{d.name}</option>
                    ))}
                  </select>
                </div>
              )}

              {emulatedRole && (
                <button 
                  className="test-mode-reset"
                  onClick={() => {
                    setEmulatedRole(null);
                    setEmulatedDept('Novo Alvorecer (Jovens)');
                  }}
                >
                  Voltar ao Original
                </button>
              )}
            </div>
          </div></details>
        )}
        <Suspense fallback={<div className="page-container" role="status" aria-live="polite">Carregando tela…</div>}>
          {currentPage!=='inicio' && <div className="mp95-trail">
            <button type="button" onClick={()=>handleNavigate('inicio')}>Início</button>
            <span>›</span>{menuItems.find(item=>item.id===currentPage)?.label}
          </div>}
          <SyncContext.Provider value={{isOnline,isSyncing,hasPendingSync,lastSyncedAt,serverRevision,status:currentSyncStatus,scopeKey:replicaScopeKey(session),replicaReady:getReplicaMeta()?.scopeKey===replicaScopeKey(session),verifyWithServer,settleConflict}}>
            <div key={[activeSession.code,activeSession.role,activeSession.department,currentPage].join('|')} className="mp95-screen">{renderView()}</div>
          </SyncContext.Provider>
        </Suspense>
      </main>

      <nav className="preview-demo-mobile-nav" aria-label="Navegação no celular">
        {mobileItems.map(item =>
          <button type="button" key={item.id} className={`preview-nav-item ${currentView === item.id ? 'active' : ''}`}
            onClick={() => {handleNavigate(item.id); setMobileMoreOpen(false);}}
            aria-current={currentView === item.id ? 'page' : undefined}>
            {item.icon}<span>{item.id === 'presenca' ? 'Chamadas' : item.id === 'central-cuidados' ? 'Cuidado' : item.label}</span>
          </button>)}
        <button type="button" className="preview-nav-item" onClick={() => setMobileMoreOpen(v => !v)} aria-expanded={mobileMoreOpen}>
          <Menu size={20}/><span>Mais</span>
        </button>
      </nav>
      {mobileMoreOpen && <div className="preview-demo-more-layer">
        <button type="button" className="preview-demo-more-backdrop" aria-label="Fechar menu" onClick={() => setMobileMoreOpen(false)}/>
        <section className="preview-demo-more-panel" role="dialog" aria-modal="true" aria-label="Outras telas">
          <div className="preview-demo-more-header"><strong>Outras telas</strong><button type="button" onClick={() => setMobileMoreOpen(false)} aria-label="Fechar"><X size={19}/></button></div>
          {PORTAL_GROUPS.map(group=>{
            const items=group.ids.map(id=>filteredMenuItems.find(item=>item.id===id&&!mobileIds.includes(id))).filter(Boolean);
            return items.length ? <section key={group.label} className="mp95-more-group">
              <h3>{group.label}</h3>
              <div className="preview-demo-more-grid">
                {items.map(item=><button type="button" key={item.id} className="preview-nav-item" onClick={()=>handleNavigate(item.id)}>{item.icon}<span>{item.label}</span></button>)}
              </div>
            </section> : null;
          })}
        </section>
      </div>}

      {/* Global Chat Widget — controlled from header */}
      {activeSession && (
        <ChatWidget 
          db={db} 
          session={activeSession} 
          onUpdateDatabase={updateDatabase} 
          onlineProfiles={onlineProfiles} 
          isOpen={chatOpen}
          onToggle={() => setChatOpen(!chatOpen)}
        />
      )}
      {quickAddModal.open && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3>Adicionar {quickAddModal.type === 'membro' ? 'Pessoa / Função' : 'Departamento'}</h3>
              <button className="modal-close" onClick={() => setQuickAddModal({ open: false, type: 'membro' })}>&times;</button>
            </div>
            
            <form onSubmit={handleQuickAddSubmit}>
              <div className="form-group">
                <label>{quickAddModal.type === 'membro' ? 'Nome Completo' : 'Nome do Departamento'}</label>
                <input type="text" name="name" className="form-control" placeholder={quickAddModal.type === 'membro' ? 'Ex: João Silva' : 'Ex: Geração Eleita'} required />
              </div>
              
              <div className="form-group">
                <label>{quickAddModal.type === 'membro' ? 'Telefone (Opcional)' : 'Descrição'}</label>
                <input type="text" name="phone" className="form-control" placeholder={quickAddModal.type === 'membro' ? 'Ex: 69992345678' : 'Ex: Irmãos e Círculo Masculino'} required={quickAddModal.type !== 'membro'} />
              </div>

              {quickAddModal.type === 'membro' && (
                <>
                  <div className="form-group">
                    <label>Endereço (Opcional)</label>
                    <input type="text" name="address" className="form-control" placeholder="Ex: Rua das Flores, 123" />
                  </div>
                  
                  <div className="form-group">
                    <label>Observações / Detalhes (Opcional)</label>
                    <textarea name="observations" className="form-control" placeholder="Detalhes ou observações sobre o participante..." rows={2} />
                  </div>

                  <div className="form-group">
                    <label>Departamento</label>
                    {activeSession && (activeSession.role === 'Líder' || activeSession.role === 'Multiplicador') ? (
                      <input
                        type="text"
                        className="form-control"
                        value={activeSession.department || ''}
                        disabled
                        style={{ background: 'rgba(255, 255, 255, 0.05)', color: 'var(--power-muted)' }}
                      />
                    ) : (
                      <select name="department" className="form-control">
                        {getVisibleDepartments(db).map(d => (
                          <option key={d.id} value={d.name}>{d.name}</option>
                        ))}
                      </select>
                    )}
                  </div>
                  
                  <div className="form-group">
                    <label>Função</label>
                    <select name="role" className="form-control">
                      {activeSession?.role === 'Multiplicador' ? (
                        <option value="Membro">Membro Comum</option>
                      ) : activeSession?.role === 'Líder' ? (
                        <>
                          <option value="Membro">Membro Comum</option>
                          <option value="Multiplicador">Multiplicador</option>
                        </>
                      ) : (
                        <>
                          <option value="Membro">Membro Comum</option>
                          <option value="Líder">Líder de Departamento</option>
                          <option value="Multiplicador">Multiplicador</option>
                          {activeSession?.role === 'Pastor' && <option value="Pastor">Pastor Auxiliar</option>}
                        </>
                      )}
                    </select>
                  </div>
                </>
              )}
              
              <div style={{ display: 'flex', gap: '1rem', marginTop: '2rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setQuickAddModal({ open: false, type: 'membro' })}>Cancelar</button>
                <button type="submit" className="btn btn-primary">Salvar Cadastro</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
