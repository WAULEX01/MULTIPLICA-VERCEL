# Multiplica Plus 8.5.0 — roteiro de homologação

## Limites
A branch experimental utiliza dados fictícios em memória. Não promover para produção, não conectar ao Supabase oficial, não registrar service worker no domínio oficial e não importar cache ou sessão da 8.4 durante os testes. A versão 8.4 continua referência funcional e de sincronização.

## Validação funcional e visual
- [ ] Abrir as 17 rotas permitidas, em cada perfil demonstrativo.
- [ ] Verificar telas em 320, 360, 390, 768 e 1366 px, sem corte lateral, com teclado aberto e navegação inferior.
- [ ] Chamadas: pesquisar nomes com acento, alternar filtros, marcar/desmarcar, editar culto antigo, trocar departamento, verificar grupos A/B e subgrupos.
- [ ] Pendências: quinta e domingo; demais dias extras. Conferir ausência de registro, duplicatas, datas futuras e histórico.
- [ ] Administração: comparar períodos, revisar gráfico, relatório semanal/mensal, diagnóstico de integridade e vínculo dos três responsáveis.
- [ ] Radar, central de cuidados e relatório WhatsApp: conferir permissões, assinatura e bloqueio diante de chamada ausente/divergente; nenhuma mensagem automática.
- [ ] Verificar agenda, aniversariantes, missões, departamentos e configurações.
- [ ] Monitor de sincronização: somente perfil pastoral; indicadores fictícios.
- [ ] Auditoria do líder: exportação fictícia, sem credenciais, sem leitura de dados reais.

## Desempenho
- [ ] Executar suíte automatizada, build TypeScript/Vite e testes com massa de 600 pessoas ou mais.
- [ ] Medir abertura e interação em Android intermediário, memória, carregamento e comportamento sob rede limitada.
- [ ] Não confundir sucesso de build ou teste unitário com validação em aparelho real.

## Integração futura em ambiente segregado
- [ ] Criar ambiente de homologação independente com dados sintéticos e credenciais próprias.
- [ ] Revisar autenticação e autorização de servidor; secretários departamentais devem ter acesso estritamente delimitado.
- [ ] Implementar vínculo persistente de responsáveis, histórico de movimentações e acompanhamento departamental.
- [ ] Definir coleta mínima de telemetria consentida, exclusiva da administração pastoral; não ler mensagens WhatsApp.
- [ ] Testar exportação local somente leitura em dispositivo de teste, remoção de credenciais e escopo departamental.
- [ ] Revalidar fila offline, deltas, tombstones, conflitos e preservação de dados com dois aparelhos e interrupções de rede.
- [ ] Validar migrações, backups e restauração em ambiente segregado.
- [ ] Documentar procedimento de retorno; não limpar cache ou forçar sincronização como mecanismo de rollback.
- [ ] Aprovação do piloto e decisão explícita de promover versão oficial.

Não medir cobertura de cuidado pelo WhatsApp, não exigir retorno de multiplicadores, não criar escala departamental. Quinta e domingo são os únicos cultos oficiais.
