# Multiplica Plus 8.5 Beta — isolamento obrigatório

Base funcional: main e0bb71be04ca5dbf562f245535d62940165f87fa. A referência oficial e www.multiplicaplus.com.br não podem ser alterados. Esta ramificação não deve ser mesclada automaticamente em main.

## Proteções iniciais
- Publicação Git desativada no vercel.json e build remoto bloqueado deliberadamente.
- Adaptador Supabase offline: ignora variáveis herdadas e não possui URL/chave de produção; CSP bloqueia conexões e envio de formulários.
- Sem registro automático de service worker, manifesto PWA ou pré-carregamento das telas.
- Primeiro transplante visual: camada Aurora 8.5; não altera componentes de negócio.
- App.tsx, api.ts, db.ts, syncEngine.ts, serverDelta.ts, localPersistence.ts, versionSync.ts, release.ts e telas funcionais preservados da base.

## Antes de publicar
1. Auditar CSS e transportar apenas apresentação, mantendo as assinaturas e ações da 8.4.
2. Criar ambiente separado com origem independente e proteção de autenticação, sem promover nem transferir domínio.
3. Configurar exclusivamente projeto de homologação bbhqzjghgcvxftfhdvdy. Nunca herdar variáveis do oficial. Validar endpoint, permissões, isolamento de cache, armazenamento, filas e funções servidoras, sem abrir dados de membros indiscriminadamente.
4. Verificar integridade dos arquivos protegidos contra a base, testes de reconexão, idempotência, exclusão, conflitos, ACK e recuperação. Não usar registros oficiais para testes de escrita.
5. Remover o bloqueio de build e publicar somente depois de verificar todos os requisitos, preservando a 8.4. O motor funcional original pode gerar gravações automáticas; acesso ao banco oficial permanece proibido nesta fase.

## Barreira de gravação — fase inicial
Proteção preliminar na Beta: bloqueia tombstones, exclusões, substituição/remoção de presença, alterações sem versão-base e lotes anormais antes da atualização local e novamente antes do RPC. Conflitos não são automaticamente rebaseados. A fila não é apagada por esse bloqueio. Endpoints herdados de mídia/agenda desativados. Limites provisórios: 30 operações por lote, 3 pessoas, 1 departamento, 1 chamada. Não constituem prova de segurança do servidor; a lógica de confirmação explícita individual, revisão de conflito, testes de concorrência/ACK, isolamento do servidor e autenticação ainda são necessários. A Beta continua sem rede e com publicação bloqueada.

## Segunda etapa visual
Três folhas de estilo EBD da demonstração foram transportadas e uma ponte CSS para a estrutura 8.4 foi adicionada. Seis telas recebem exclusivamente classes adicionais (Início, Painel, Chamadas, Pessoas, Radar e Relatórios). A reversão dessas classes reproduz exatamente o arquivo anterior, sem trocar handlers, filtros, permissões ou fórmulas. Ainda falta validar visualmente, migrar componentes de apresentação adicionais, testar e liberar a publicação em origem separada. A barreira de publicação e o adaptador offline permanecem ativos.

## Terceira etapa visual
Navegação em grupos no desktop e menu Mais, sempre após o filtro original de permissões. Mantidos identificadores e handlers das rotas. Seis telas complementares recebem classes de apresentação, sem alteração funcional. Adicionados testes unitários do agrupamento; execução completa e validação visual ainda pendentes. Publicação continua bloqueada.
