# Inventário inicial — 8.5 Original (referência imutável)
Base: 8e50a0d1d6b55d3ca48ee356ce15a061d192f5c4. Inspeção do PreviewDemoApp.tsx, módulos de preview, testes existentes e comparação com main. Este inventário não certifica funcionamento no navegador.
| Área | Componente de referência | Integração necessária |
|---|---|---|
| Início | PortalHome / PreviewEbdPortal | Indicadores e navegação segundo identidade autenticada |
| Painel geral | DashboardView | Métricas reais, seleção semanal, cadastros recentes, contato manual |
| Membros | PeopleListView | Consultas limitadas por perfil, edições com versão base e permissão |
| Chamadas | AttendanceView | Presenças reais, filtros, confirmação de alteração, conflitos |
| Radar | DemoSimpleRadar / RadarView | Ausências reais e registros de cuidado, sem inferir ausência quando falta chamada |
| Departamentos | PreviewDepartmentsPortal | Vínculos reais e administração autorizada |
| Relatórios | ReportsView | Cálculos e período com dados reais, sem exportar informações indevidas |
| Agenda | PreviewAgendaPortal | Eventos reais, alterações autorizadas, sem integração externa automática |
| Aniversariantes | PreviewBirthdaysPortal | Datas autorizadas e contato manual |
| Missões especiais | PreviewMissionsPortal | Tarefas e históricos autorizados |
| Tutorial | PreviewTutorialPortal | Orientação conforme papel real |
| Administração | DemoAdminCenter / PreviewExecutiveMetrics | Indicadores semanais/mensais, auditoria, diagnósticos, responsáveis |
| Central de cuidados | DemoCareCenter | Acompanhamento pastoral por escopo |
| Central de pendências | DemoCallOverview | Quinta e domingo oficiais, dias extras, autor/horário, histórico, registro de follow-up |
| Ranking departamental | DemoDepartmentRanking | Cálculos sobre chamadas reais, sem penalizar cultos ainda não ocorridos |
| Relatório para equipe | DemoCareReport | Somente chamada válida não divergente; mensagem editável, cópia manual |
| Configurações | PreviewSettingsPortal | Preferências sem dados sensíveis, laboratório e auditoria separados da operação |
## Serviços e recursos transversais
- PreviewResponsibilities: líder principal e dois secretários distintos; validar vínculo ativo, persistência e permissão no servidor. Não converter atribuição em elevação automática de privilégio.
- PreviewExecutiveMetrics: auditoria de homônimos, telefones compartilhados, departamentos inexistentes, referências e chamadas divergentes. Alertas somente; não mesclar nem excluir automaticamente.
- PreviewSyncLab, PreviewSyncModel, PreviewRecovery e PreviewLabPersistence: simulam falhas/ACK/conflitos; não representam dispositivos reais. Indicadores reais devem vir de recibos e metadados autorizados.
- PreviewDeviceAuditModel e AuditPresentation: projeção mínima e escopo; nunca ler fila ou logs de outros aparelhos sem autorização. Não confundir desconhecido com zero.
- PreviewLoadScenario / PreviewBenchmark: massas 24/600/1200 sintéticas; manter fora da operação real.
- welcomeContact: somente abrir contato por ação deliberada, sem disparo automático.
- Autenticação demo: seletor pastor/secretaria/líder/secretário departamental NÃO é autenticação. Na 8.4 há papéis Pastor Admin, Pastor, Secretaria Geral, Líder, Multiplicador e Membro; escopo de líder/multiplicador e permissões novas devem ser comprovados no servidor. Secretário departamental demonstrativo não é um papel real validado.
- Contrato existente na 8.4: mp_login, mp_get_snapshot, mp_pull_changes, mp_sync_push, troca de departamento, logout. Não transplantar rebase automático, reset global ou persistência de token. Verificar gateway de homologação primeiro.
- Demo atual nasce de createPreviewDemoDatabase e atualiza apenas memória. src/main.tsx monta PreviewDemoApp; src/services/supabase.ts bloqueia rede. Preservar essa versão e seus testes, adicionar integração separada, sem simplesmente trocar CSS do App 8.4.
## Critério de aceite
As 17 áreas devem continuar acessíveis nos perfis autorizados e manter aparência/fluxo original. Realizar regressão visual e funcional, leitura autenticada, testes de escopo e escrita isolada; cada módulo deve registrar resultado, fonte de dados, status e limitações. Não considerar demonstração ou consulta parcial como integração operacional.
