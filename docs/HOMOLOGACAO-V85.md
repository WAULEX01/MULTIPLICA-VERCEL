# Multiplica Plus 8.5.0 — roteiro de homologação

## Limites
A branch experimental utiliza dados fictícios em memória, exceto o laboratório pastoral opcional que armazena somente uma sequência de eventos de teste em IndexedDB próprio. Não promover para produção, não conectar ao Supabase oficial, não registrar service worker no domínio oficial e não importar cache ou sessão da 8.4 durante os testes. A versão 8.4 continua referência funcional e de sincronização.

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

## Homologação local — fase implementada
Acessar como Pastor > Administração > Sincronização > Ativar / recuperar histórico. O armazenamento local exclusivo `mp85_homologacao_eventos_ficticios_v1` contém somente uma lista limitada de eventos enumerados, não cadastros, presenças reais, tokens ou credenciais. O acesso requer localhost ou subdomínio HTTPS de prévia da Vercel com prefixo do projeto; os aliases oficiais são rejeitados. O modelo de servidor permanece simulado.

Roteiro de aceitação:
1. Ativar histórico, reiniciar o cenário se necessário, simular perda de internet e tentar confirmação. Devem permanecer duas operações.
2. Recarregar o navegador, voltar ao laboratório e recuperar histórico. As duas pendências devem permanecer.
3. Restabelecer conexão simulada, perder confirmação e recuperar histórico novamente. A primeira operação foi aplicada no modelo, mas ainda permanece na fila.
4. Confirmar a primeira operação: não duplicar aplicação. Confirmar a segunda: fila vazia.
5. Abrir segunda aba no mesmo endereço, recuperar histórico; transações de escrita devem ler o último estado confirmado antes de acrescentar evento. A interface da outra aba é atualizada ao recuperar, não automaticamente.
6. Reiniciar somente a simulação, mediante confirmação. Isso não limpa cache oficial nem altera dados da igreja.
7. Repetir em aparelho físico. Não considerar o teste de serialização equivalente a validação real de IndexedDB, rede ou dois dispositivos.

## Bloqueio externo — próximo marco
Na consulta de 04/12/2026 não foi encontrado um projeto Supabase separado para 8.5 nem branch de banco de homologação existente. Não criar recurso com cobrança sem autorização específica. Não usar os bancos dos demais aplicativos. Antes de habilitar rede: confirmar organização e custo, provisionar projeto separado, aplicar esquema de teste revisado com RLS e políticas por departamento, usar credenciais específicas e dados sintéticos, validar operações e conflitos contra servidor real, configurar uma prévia dedicada com origem autorizada e comprovar que o projeto oficial está inacessível a essa prévia. Manter a branch atual isolada até essa etapa.

## Proposta de integração — 04/12/2026
Arquivos preparados: `docs/homologacao-v85/schema-proposta.sql` (rascunho não executado) e `src/preview/PreviewHomologationGuard.ts` (validador não conectado a cliente de rede). A proposta contém oito tabelas exclusivamente de teste: departamentos, perfis, pessoas sintéticas, chamadas, presenças, responsáveis, recibos de operações e diagnósticos. RLS habilitada, clientes somente leitura; gravações transacionais e idempotência no servidor ainda precisam ser implementadas e testadas. O SQL não é migração automática. O bloqueio por projeto/origem no cliente é uma camada adicional, não substitui RLS ou autorização do servidor.
Antes de executar: confirmar organização, consultar custo e obter autorização específica se houver cobrança; criar projeto vazio separado, verificar seu identificador; revisar SQL, aplicar somente lá, criar identidades fictícias e testar RLS com contas distintas. O script exige uma confirmação de sessão e rejeita um projeto com tabelas públicas existentes; isso não substitui a verificação do identificador do projeto. Não executar no oficial.
Matriz de aceitação: usuário sem perfil/inativo não lê registros; pastor lê diagnósticos e departamentos; secretário-geral lê departamentos, não diagnósticos; líder e secretário departamental leem somente seu departamento; nenhum cliente escreve diretamente, inclusive pastor. Confirmar com consultas de autenticação reais e Database Advisors antes de expor schema à API. Testar também presença cruzada, duplicata lógica, tombstones e replay de recibo. Implementar o serviço de escrita em transação separadamente após validação. Não houve execução SQL remota nesta fase.
Referências: https://supabase.com/docs/guides/database/postgres/row-level-security e https://supabase.com/docs/guides/api/securing-your-api.

## Alternativa gratuita — PostgreSQL local
A criação de outro projeto Supabase gratuito foi recusada pelo limite de dois projetos ativos. Nenhum projeto foi pausado e nenhum recurso pago foi contratado.
Foi preparado um laboratório PostgreSQL 17 descartável, sem publicar portas e com rede desativada no contêiner. Arquivos em `docs/homologacao-v85/`:
- `schema-proposta.sql`: esquema e RLS anteriormente preparados.
- `transacao-local.sql`: escrita transacional local, restrita ao operador; bloqueio de registros, recibo idempotente por autor/operação, impressão digital do conteúdo, deltas de presença e conflitos conservadores. Não expor diretamente ao navegador; o futuro serviço autenticado deve derivar o autor da sessão verificada. Não é o protocolo oficial.
- `teste-rls-local.sql`: seis identidades fictícias, permissões de leitura e bloqueios de escrita.
- `teste-transacao-local.sql`: testes de repetição, escopo, remoção obsoleta e tombstone.
- `executar-testes-locais.sh`: provisiona contêiner novo, executa testes e duas conexões concorrentes, encerra somente seu próprio contêiner. Requer Docker local; imagem pode precisar ser baixada. Em Windows, usar WSL com Docker ou Git Bash com Docker acessível. Na raiz da cópia da branch: `bash docs/homologacao-v85/executar-testes-locais.sh`.
A sessão de desenvolvimento não dispõe de Docker ou binários PostgreSQL; os testes SQL foram escritos, mas não executados. O contexto auth.uid() é emulado por uma configuração de sessão do PostgreSQL, não é Supabase Auth. Nenhuma autenticação real, API, sincronização entre celulares ou política de servidor em produção foi validada. Próximo marco: executar a suíte em computador com Docker e revisar logs; então integrar API autenticada em laboratório segregado.

## Camada HTTP de homologação local
Arquivos `api-local.mjs` e `teste-api-local.mjs`: servidor Node.js exclusivamente loopback (127.0.0.1), tokens aleatórios temporários de teste, autor derivado da sessão, validação de formato e limites, bloqueio de origem web, respostas ACK/conflito/falha e adaptador Docker. Não publicar como endpoint do aplicativo. Nenhum token real, serviço remoto ou acesso ao banco oficial. Executar `npm run test:lab-http` para a suíte HTTP sem PostgreSQL (adaptador controlado) ou `bash docs/homologacao-v85/executar-testes-locais.sh` para incluir PostgreSQL real, RLS, concorrência e o teste HTTP integrado. Em 04/12/2026 três testes HTTP locais com adaptador controlado passaram; o teste PostgreSQL foi ignorado por indisponibilidade de Docker e PostgreSQL nesta sessão. Os testes não validam Supabase Auth, persistência real da fila do PWA, comunicação por rede entre celulares, nem autorização de produção. A prévia publicada continua sem rede.

## Fila persistente de homologação — Node.js local
`fila-local.mjs` grava apenas operações sintéticas em diretório temporário dedicado, por identidade, com arquivo exclusivo, troca atômica e sincronização em disco. O envio é serial, cada ACK precisa corresponder ao ID da operação; falhas, conflitos, respostas inválidas e sessão incorreta não descartam a fila. Após falha de gravação, interrompe novas operações até reabrir. Um bloqueio de sessão pode ser retomado explicitamente depois de corrigir a sessão; conflito não é resolvido automaticamente. Se o processo morrer mantendo o lock, a abertura falha de forma conservadora; revisar se não existe escritor ativo antes de uma recuperação manual. Não é a fila IndexedDB do PWA, não está ligada à 8.4 e não é executada pela prévia publicada.
`teste-fila-local.mjs` contém quatro cenários de aceitação, incluindo arquivo inválido, fechamento/reabertura e perda de ACK HTTP com adaptador controlado. Comando `npm run test:lab-http` inclui os testes HTTP e de fila; o teste PostgreSQL exige o contêiner descartável do executor. Não presumir aprovação a partir do build da Vercel: a suíte local não é chamada no prebuild. Compatibilidade da sincronização de diretório em Windows requer teste (preferir Linux/WSL). Nenhum serviço pago contratado.

## Recuperação automática — controlador local
`recuperacao-local.mjs`: recuperação limitada a quatro tentativas por padrão, espera de 1, 2 e 4 segundos, deduplicação de chamadas concorrentes, interrupção diante de conflito/sessão bloqueada e diagnóstico por tentativa, sem remover itens pendentes. O cancelamento impede novas tentativas, não interrompe uma gravação já em andamento. O controlador é de laboratório, ainda não está conectado à fila do PWA ou aos gatilhos de rede dos celulares. Quatro testes unitários com fila e relógio controlados executados no Node.js 22.16.0, todos aprovados; hashes dos arquivos testados conferidos com o repositório. A aprovação não equivale a teste de persistência real ou PostgreSQL. A suíte completa continua acessível via `npm run test:lab-http`.

## Recuperação demonstrativa na interface 8.5
O painel Pastor > Administração > Sincronização oferece recuperação de fila fictícia com até quatro tentativas, espera progressiva após falta de confirmação, teste de ACK perdido e interrupção manual. Pode usar a memória ou o histórico de eventos IndexedDB já isolado. Se o armazenamento falhar, as contagens passam a desconhecidas e uma nova leitura é exigida antes de continuar. O cancelamento impede novas tentativas, não desfaz uma transação já iniciada. A recuperação é iniciada manualmente no painel; não há sincronização de rede ou de registros reais. Quatro testes foram adicionados ao prebuild existente para verificar ACK perdido, fila offline, conflitos/cancelamento e isolamento. A validação em aparelhos físicos continua pendente.
