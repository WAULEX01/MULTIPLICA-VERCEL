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

## Auditoria funcional do servidor (16/12/2026)
Projeto auditado exclusivamente: bbhqzjghgcvxftfhdvdy (cópia). RPCs mp_login, mp_get_snapshot, mp_sync_push, mp_pull_changes, mp_logout e mp_switch_department existem com as assinaturas esperadas. As funções legadas não têm EXECUTE concedido a anon/authenticated na cópia; não liberar em bloco nem reutilizar as credenciais copiadas. A autenticação pelo navegador ainda não foi validada.

Teste transacional real em PostgreSQL: sessões e registros sintéticos, sem alterar registros preexistentes. Dez verificações retornaram true: sessão inválida rejeitada; criação de pessoa; ACK duplicado sem segunda gravação; edição parcial preservando demais campos; edição com versão-base antiga rejeitada; tentativa de edição por multiplicador de outro departamento rejeitada; criação de chamada; união de duas adições de presenças com a mesma versão-base (sequencial, simulação de concorrência); snapshot com schema 11; rollback integral dos registros, sessões e recibos sintéticos. Contagens antes/depois: 5668 entidades, 8016 recibos, 0 sessões legadas, revisão máxima 19717, 0 registros beta-audit. A sequência de revisão da CÓPIA avançou de 19717 a 19723 (sequências PostgreSQL não retrocedem com rollback). Nenhuma operação foi executada no projeto oficial.

Limitações: sessão de teste inserida temporariamente pelo administrador do banco, não foi login real; teste do RPC direto não prova a barreira do navegador, concorrência real nem recuperação offline. O RPC legado permite operações destrutivas para perfis privilegiados e permite exceção de conflito para patches de presença. Para habilitar conexão compartilhada será necessário auditar o servidor oficial de modo somente leitura, verificar proteção contra substituição de metadados de chamada por patches concorrentes e impedir acesso destrutivo automático na Beta com controles que não dependam exclusivamente do cliente. A publicação segue bloqueada; nenhum domínio foi alterado.

## Auditoria de autenticação original (16/12/2026)
Teste executado somente na cópia bbhqzjghgcvxftfhdvdy, usando mp_login/mp_get_snapshot/mp_switch_department/mp_logout reais, com quatro pessoas sintéticas e senha aleatória efêmera, sem consultar ou revelar senhas reais. Doze verificações positivas: login válido; senha errada negada; inativo negado; membro sem perfil de acesso negado; perfil e departamento corretos; token armazenado como hash; snapshot inclui próprio cadastro; snapshot não retorna campo password; isolamento de registro de outro departamento; troca para departamento proibido negada; logout invalida sessão; rollback dos registros e sessões sintéticos. Entidades 5668, recibos 8016, sessões legadas 0, revisão máxima 19717, registros de teste 0 após execução. Apenas a sequência da cópia avançou de 19723 a 19727, comportamento normal de sequências PostgreSQL em rollback.

A cópia contém 62 registros de login não excluídos com hash legado SHA-256. Não reativar autenticação legada diretamente para anon/authenticated: ambos continuam sem EXECUTE em mp_login. Login pela interface, autorização para acesso à cópia e testes HTTP/end-to-end continuam pendentes. Propor camada de acesso restrita de homologação (usuário autorizado e credenciais de teste), nunca liberar credenciais reais de todos os membros na cópia, jamais alterar o oficial. O uso de SHA-256 legado merece avaliação futura separada, sem modificar autenticação ou senhas da 8.4 neste projeto. Nenhum dado oficial, domínio, deploy ou configuração de produção foi modificado.

## Porta restrita de laboratório (16/12/2026)
Gateway `mp85_lab_rpc` criado somente na cópia: autenticação Supabase Auth na conta já autorizada, sessão legada emitida por `mp_login` exclusivamente para perfil fictício com prefixo de laboratório e expiração de 30 minutos, leitura de dados sintéticos segregados, delta por revisão e logout. Acesso anônimo, credenciais copiadas, escrita de negócio e troca para departamento externo bloqueados. 15 verificações SQL transacionais aprovadas; nenhuma fixture permaneceu após rollback. Adaptador Beta aponta exclusivamente ao projeto de teste (chave publicável), bloqueia RPCs legadas diretas, mantém tokens em memória, e só monta o App em localhost/127.0.0.1. Geração de cache independente. Esta fase usa dados sintéticos e somente consulta, não o histórico real. A publicação automática e o build remoto permanecem bloqueados; compilação, login HTTP e interface real ainda precisam ser verificados. O objetivo posterior continua integração com dados oficiais mediante validações adicionais.
