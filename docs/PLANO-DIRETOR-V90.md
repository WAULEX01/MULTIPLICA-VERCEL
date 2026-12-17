# Multiplica Plus 9.0 — Portal EBD | Plano diretor vigente

## Decisão do responsável (16/12/2026)

A interface Portal EBD passa a chamar-se **Multiplica Plus 9.0** e é a única linha de desenvolvimento futura. Não retomar Aurora, Beta 8.5 ou outras experiências sem decisão expressa do responsável. Preservar essas referências inativas, sem exclusões e sem suspender recursos compartilhados.

## Referências protegidas

| Recurso | Estado |
|---|---|
| Produção 8.4, branch main em e0bb71be04ca5dbf562f245535d62940165f87fa | Oficial; não alterar, mesclar, promover ou apontar domínio da 9.0 |
| Portal EBD, design/v8.5-portal-ebd-experiment em 8e50a0d1d6b55d3ca48ee356ce15a061d192f5c4 | Referência visual histórica imutável |
| integracao/v8.5-original em e933cedafe6c0e5a3ba550ac8a4f5d8c9f61f128 | Última base integrada; origem direta da 9.0, preservada |
| integracao/v9.0-portal-ebd | Linha única ativa de desenvolvimento |
| design/v8.5-preview-jovial (Aurora) e integracao/v8.5-beta | Suspensas para desenvolvimento; não excluir branches/deploys |
| Supabase multiplica-plus-8 (qaaijdopbuhcfsuvtaew) | Exclusivamente produção 8.4 |
| Supabase multiplica-plus-85-teste (bbhqzjghgcvxftfhdvdy) | Reutilizar exclusivamente como homologação da 9.0; sem nova instância ou custo |
| Vercel multiplica-plus-85-lab (prj_Gi14YyFsRsUu4VNnQTlPExMVnU2i) | Laboratório independente confirmado, acesso concedido; apenas preview estático offline da 9.0, sem promoção |

A conferência encontrou ambos os bancos ativos e saudáveis, sem banco independente dedicado a Aurora/Beta. A Vercel não retornou projetos do Multiplica pelo conector nesta sessão, portanto recursos remotos antigos não foram pausados, excluídos ou renomeados. Nada foi alterado em Supabase, Vercel ou produção. Manter o nome técnico do banco de homologação e dos contratos RPC/armazenamento atuais por compatibilidade.

## Marcos e condições de avanço

1. Identidade e versionamento 9.0.0, mantendo aparência, navegação, funcionalidades e proteções da base Portal EBD.
2. Revalidar build, 101 testes de unidade/contrato, amostras desktop/mobile, SQL descartável e piloto fictício. O caso HTTP integrado que dependia de Postgres permanece pendente se ignorado.
3. Auditar escopo exclusivo de leitor da função agregada do piloto; a função nominal anterior ainda é autorizada para o leitor previamente habilitado. Não ampliar allowlist nem revogar permissões antigas automaticamente. Validar autorização negativa e dados reais somente agregados, na cópia existente.
4. Restabelecer acesso à Vercel, confirmar projeto independente e publicar somente pacote estático auditado para homologação, sem custo adicional. Não alterar main, DNS, projeto/aliases oficiais ou permitir deploy automático. Não considerar a prévia pública histórica uma publicação da 9.0.
5. Testar login real do piloto na cópia, com conta autorizada e sem senhas/tokens no chat/repositório. Nenhuma conexão com banco oficial.
6. Integrar gradualmente cada módulo da interface Portal EBD por adaptadores com autorização real e escopo por departamento; manter layouts originais, não usar demo como fallback real.
7. Comparar desempenho e integridade, validar dispositivos, concorrência, conflitos, perda de ACK, fila e recuperação. Antes de qualquer escrita, comprovar backup completo e restauração independente do banco oficial; jamais sobrescrever dados reais em testes.
8. Somente após aprovação explícita de todas as etapas, decidir eventual promoção a produção. Até lá, 8.4 segue oficial e operacional.

Os protocolos e resultados anteriores continuam aplicáveis: [plano histórico](PLANO-DIRETOR-V85-ORIGINAL.md), [mapa funcional](MAPA-FUNCIONAL-V85-ORIGINAL.md) e [proteção de dados](PROTECAO-DADOS-V85.md). O presente plano substitui apenas a nomenclatura, linha ativa e escolha da interface, não relaxa nenhum requisito de segurança.

## Registro inicial da 9.0

- Alteração de marca da demonstração e piloto: versão 9.0.0 em telas, metadados e auditoria fictícia. Nenhuma migração, alteração de schema, regras de sincronização, dados, CSS visual ou contratos RPC.
- CI independente ajustada para a branch 9.0. A aprovação exige a suíte completa; a migração de nome não implica publicação nem conexão real.

- CI 49954544202, commit bb8f0ca, aprovada: 77 testes de baseline e 24 de contrato, 11 HTTP/fila aprovados com 1 integrado ignorado; compilação original e piloto, SQL PostgreSQL descartável, navegação 17 telas desktop e 17 mobile e login/negação/logout simulado aprovados. Artefato sintético v90-portal-ebd-navegacao (17070719637). Este resultado não certifica autenticação real, integração completa ou produção. Próximo gate: autorização exclusiva de resumo e acesso confirmado à Vercel independente.

- Fase de autorização exclusiva: auditoria READ ONLY da cópia confirmou totais e ausência de IDs inválidos ou duplicados nos registros elegíveis; proposta de projeção de totais separada, sem elevação de privilégios, testada apenas com fixtures. Arquivos em docs/homologacao-v90/; CI deve confirmar resultado. Nenhuma DDL/DML, usuário, permissão de projeto, deploy ou integração real alterados. Vercel continua sem projetos retornados pelo conector.

- CI 49956621263, commit 59419b5, aprovada integralmente: leitor exclusivo de resumo validado com fixtures PostgreSQL, SQL anterior, builds, laboratório HTTP/fila, 17 telas desktop e mobile e autenticação simulada aprovados. O teste integrado anteriormente ignorado permanece uma limitação. A prova não é migração executável na cópia real e não certifica login real. Restam autorização da equipe Vercel, revisão da migração aditiva isolada, identidade de teste e publicação segura independente.

## Publicação estática de homologação 9.0 — 16/12/2026

- Autorização de acesso à equipe Vercel pessoal restabelecida e projeto independente identificado. O alias do laboratório project-87jnu.vercel.app e a produção do laboratório dpl_GH6mwaE3znFQUXYpcNkjiir5Qac8 permaneceram intactos; nenhum domínio oficial alterado.
- CI 49957621308 no commit b968dabbb441521a700e51165439b50124463d11 aprovada, incluindo 17 telas desktop e 17 mobile no pacote estático, SQL sintético, login simulado e compilação. O erro de nome da pasta em CI 49957354801 foi corrigido (static em vez de assets). Artefato 17072607870, 22 arquivos; conferência de hashes SHA-1 dos arquivos enviados e dos arquivos na Vercel: 22/22 iguais. Sem service worker, manifest, endpoints, piloto, ou identificadores/chaves dos bancos no pacote; CSP connect-src none e noindex confirmados via HTTP 200.
- Preview protegido (target null, sem aliases): https://multiplica-plus-85-qyg5oryeh-waulex01s-projects.vercel.app/ — deployment dpl_HHJqH8BGQgSWHZjRzT5w38LQBxA2, READY. Acesso HTTP autenticado à raiz retorna título Multiplica Plus 9.0. O navegador do usuário ainda deve confirmar a visualização real da prévia.
- Próximos gates: migração aditiva revisada na cópia independente (só agregados), autenticação real segura, integração por módulo, backup restaurável antes de qualquer escrita. Nenhum acesso a registros reais ou ao banco oficial pelo preview publicado; nenhuma promoção a produção.
