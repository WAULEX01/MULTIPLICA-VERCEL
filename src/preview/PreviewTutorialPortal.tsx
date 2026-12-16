import { useState } from 'react';
import type { UserSession } from '../services/db';
import { ArrowRight, BookOpen, CheckCircle2, ChevronDown, ClipboardCheck, CloudOff, HeartHandshake, HelpCircle, LayoutDashboard, LockKeyhole, Search, ShieldCheck, Users } from 'lucide-react';

type Props={session:UserSession;onNavigate:(page:string)=>void};
const lessons=[
  {id:'home',title:'Conheça seu painel',desc:'Comece pelo Início e veja os principais atalhos do seu perfil.',icon:LayoutDashboard,route:'inicio',for:['all']},
  {id:'calls',title:'Como registrar uma chamada',desc:'Escolha departamento, data e culto; confira os nomes antes de confirmar as presenças fictícias.',icon:ClipboardCheck,route:'presenca',for:['pastor','secretaria','lider']},
  {id:'people',title:'Encontre pessoas rapidamente',desc:'Use busca por nome, filtros e cartões de dados para localizar participantes.',icon:Users,route:'membros',for:['pastor','secretaria','lider']},
  {id:'care',title:'Acompanhe o cuidado pastoral',desc:'Identifique os casos que precisam de contato e consulte a Central de Cuidados.',icon:HeartHandshake,route:'central-cuidados',for:['all']},
  {id:'departments',title:'Explore seus departamentos',desc:'Entenda os indicadores e confira histórico, líderes e multiplicadores.',icon:Search,route:'departamentos',for:['pastor','secretaria','lider']},
  {id:'security',title:'Entenda a versão de testes',desc:'Conheça o isolamento do banco oficial e o funcionamento dos dados de demonstração.',icon:LockKeyhole,route:'configuracoes',for:['pastor','secretaria','lider']},
] as const;
const faqs=[
  {q:'Os cadastros são reais?',a:'Não. Esta versão usa somente dados fictícios criados para experimentar as telas do aplicativo.'},
  {q:'Um teste pode modificar a versão 8.4?',a:'Não através desta prévia isolada. O Supabase oficial e as rotinas de sincronização estão bloqueados neste ambiente.'},
  {q:'Por que minhas alterações somem ao recarregar?',a:'Porque os exemplos ficam somente na memória do navegador. Isso permite experimentar sem criar dados oficiais.'},
  {q:'Como saber se o líder pode ver todas as equipes?',a:'Na demonstração, troque o perfil de teste e observe a navegação. O perfil Líder enxerga apenas o próprio departamento nas áreas preparadas para ele.'},
  {q:'Posso utilizar esta demonstração para registrar cultos reais?',a:'Não. Continue usando a versão oficial 8.4 para os registros reais até que a nova versão seja homologada e autorizada.'},
];
export function PreviewTutorialPortal({session,onNavigate}:Props){
  const [open,setOpen]=useState<number|null>(0);
  const [complete,setComplete]=useState<string[]>([]);
  const role=['Pastor','Pastor Admin'].includes(session.role)?'pastor':session.role==='Secretaria Geral'?'secretaria':session.role==='Líder'?'lider':'other';
  const visible=lessons.filter(l=>(l.for as readonly string[]).includes('all')||(l.for as readonly string[]).includes(role));
  const progress=Math.round(100*visible.filter(l=>complete.includes(l.id)).length/(visible.length||1));
  const toggle=(id:string)=>setComplete(previous=>previous.includes(id)?previous.filter(x=>x!==id):[...previous,id]);
  return <div className="mp85-complementary mp85-tutorial">
    <header className="mp85-comp-hero">
      <div><span className="mp85-comp-eyebrow"><BookOpen size={15}/> GUIA DE UTILIZAÇÃO</span><h1>Aprenda a usar o Multiplica Plus</h1><p>Orientações práticas, adaptadas ao seu perfil, para que cada pessoa encontre o que precisa sem dificuldades.</p></div>
      <span className="mp85-comp-status safe"><ShieldCheck size={16}/> Treinamento seguro</span>
    </header>
    <div className="mp85-tutorial-layout">
      <div className="mp85-tutorial-main">
        <section className="mp85-comp-surface">
          <div className="mp85-comp-section-head"><div><span className="mp85-comp-eyebrow">SEU APRENDIZADO</span><h2>Primeiros passos</h2></div><span className="mp85-comp-status">{visible.length} etapas</span></div>
          <div className="mp85-tutorial-progress"><div><strong>{progress}% concluído</strong><span>{visible.filter(l=>complete.includes(l.id)).length} de {visible.length} etapas marcadas</span></div><div className="mp85-tutorial-progress-track" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso do tutorial"><span style={{width:progress+'%'}}/></div></div>
          <div className="mp85-tutorial-lessons">{visible.map((lesson,i)=><article className="mp85-tutorial-lesson" key={lesson.id}>
            <div className="mp85-tutorial-lesson-icon"><lesson.icon size={21}/></div>
            <div className="mp85-tutorial-lesson-main"><span className="mp85-comp-eyebrow">ETAPA {String(i+1).padStart(2,'0')}</span><h3>{lesson.title}</h3><p>{lesson.desc}</p>
              <div className="mp85-comp-actions"><button type="button" className="mp85-comp-button subtle" onClick={()=>onNavigate(lesson.route)}>Abrir tela <ArrowRight size={16}/></button><button type="button" className={`mp85-comp-button ${complete.includes(lesson.id)?'primary':'subtle'}`} onClick={()=>toggle(lesson.id)} aria-pressed={complete.includes(lesson.id)}><CheckCircle2 size={17}/>{complete.includes(lesson.id)?'Concluída':'Marcar como aprendida'}</button></div>
            </div>
          </article>)}</div>
        </section>
        <section className="mp85-comp-surface">
          <span className="mp85-comp-eyebrow">DÚVIDAS FREQUENTES</span><h2>Perguntas e respostas</h2>
          <div className="mp85-tutorial-faq">{faqs.map((item,i)=><div className="mp85-tutorial-question" key={item.q}><button type="button" aria-expanded={open===i} onClick={()=>setOpen(previous=>previous===i?null:i)}><span>{item.q}</span><ChevronDown size={19}/></button>{open===i&&<p>{item.a}</p>}</div>)}</div>
        </section>
      </div>
      <aside className="mp85-tutorial-aside">
        <section className="mp85-comp-surface">
          <span className="mp85-comp-eyebrow">PARA SEU PERFIL</span><h2>{session.role==='Membro'?'Secretário departamental':session.role}</h2>
          <p className="mp85-comp-intro">{role==='pastor'?'Acompanhe a visão geral, as chamadas e a evolução de cada equipe.':role==='secretaria'?'Organize cadastros, acompanhe chamadas e prepare relatórios para a gestão.':role==='lider'?'Priorize seu departamento, registre chamadas e cuide das pessoas.':'Utilize a Central de Cuidados para organizar a comunicação do seu departamento.'}</p>
          <button type="button" className="mp85-comp-button primary" onClick={()=>onNavigate('inicio')}>Ir para o início <ArrowRight size={17}/></button>
        </section>
        <section className="mp85-comp-surface">
          <span className="mp85-comp-eyebrow">REGRAS DA DEMONSTRAÇÃO</span>
          <div className="mp85-tutorial-safety"><div><CloudOff size={18}/><span>Sem conexão com registros oficiais</span></div><div><LockKeyhole size={18}/><span>Sem login ou senhas reais</span></div><div><HelpCircle size={18}/><span>Dados fictícios restauráveis</span></div></div>
        </section>
      </aside>
    </div>
  </div>;
}
