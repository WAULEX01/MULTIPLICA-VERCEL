# Plano diretor autorizado — Multiplica Plus 8.5 Original Integrada
Autorização integral do responsável em 16/12/2026. Escopo: desenvolver, testar e publicar somente em ambiente independente, sem custos adicionais. A versão 8.4 oficial não será alterada.
## Marcos preservados
- Produção `main`: e0bb71be04ca5dbf562f245535d62940165f87fa.
- Demonstração original `design/v8.5-portal-ebd-experiment`: 8e50a0d1d6b55d3ca48ee356ce15a061d192f5c4; base exclusiva deste trabalho.
- Beta anterior suspensa `integracao/v8.5-beta`: f559f3740bce255fad0082989154e8685c496679.
- Nova branch `integracao/v8.5-original`. Não mesclar main, não modificar os três marcos, não importar o repositório na Vercel. Bloqueio de deploy Git e build da Vercel na raiz. A CI de validação não publica.
- Banco de homologação existente: bbhqzjghgcvxftfhdvdy. Produção: qaaijdopbuhcfsuvtaew, somente consultas administrativas de metadados durante auditorias. Nenhum DDL/DML, alteração de RLS, segredo, DNS, alias ou configuração de produção.
- Projeto Vercel independente já criado: multiplica-plus-85-lab; confirmar domínio e acesso antes de qualquer publicação. Conector anteriormente retornou 404. Não reutilizar o projeto oficial para deploy.
## Fases e gates
1. Preservar os marcos e bloquear publicação: executado ao criar a branch.
2. Inventariar interface, regras, dependências e lacunas: inventário inicial em MAPA-FUNCIONAL-V85-ORIGINAL.md; complementar com execução dos testes de referência.
3. Injetar serviços por adaptador, preservando o shell e componentes originais. Manter modo demo separado; proibir dados sintéticos como fallback do modo real.
4. Identidade derivada do servidor, não do seletor fictício. Contrato de papéis e escopo por departamento; não conceder privilégios novos com base no demo.
5. Consultar cópia de dados reais somente por gateway autenticado, mínimo necessário, sem senhas ou tokens persistidos, sem misturar dados demo/real. Não usar service role no frontend. Testar autorização negativa e não persistência.
6. Integrar cada módulo do mapa, preservando comportamento visual. Distinguir indicadores não disponíveis, pendências, ausência de chamada e valores zero.
7. Escrita manual validada no servidor, operações idempotentes, versão base, recibos ACK, conflitos preservados, sem rebase automático nem exclusões em massa. Testes com fixtures exclusivas da homologação, jamais nos registros reais. Não ativar reset global. Exclusão individual somente com permissão e confirmação. Nenhum envio WhatsApp automático.
8. Medir contra 8.4 com mesma massa, dispositivo e condições; metas: -40% carregamento, -25% memória, navegação ideal <500ms. Reportar resultados medidos e não promessas.
9. Testar desktop/mobile, perfis, concorrência, perda de ACK, rede, cache e recuperação. Guardar evidências. Não declarar teste de interface simulada como validação real.
10. Publicar somente pacote estático auditado no projeto separado. A conexão de produção depende de comprovar compatibilidade, autorização e ausência de impacto; parar se exigir alterações no oficial. Não promover/alterar a 8.4.
## Decisões e bloqueios
A autorização permite ajustes dentro deste escopo, não desbloqueia acesso a serviços externos nem autoriza custos. Nenhuma etapa pode ser considerada aprovada se seus testes falharem. Não é uma tarefa assíncrona: retomar deste arquivo em cada execução, sem repetir perguntas de escopo. Manter registro de commits, testes e pendências.

## Registro de execução — 16/12/2026
- Baseline 2a2f73c: CI 49808957173 aprovada. 77 testes Vitest em 8 arquivos, build TypeScript/Vite aprovado, 11 testes HTTP/fila aprovados e 1 teste SQL/HTTP integrado ignorado. Não é certificação de banco, navegador ou aparelhos. Dependência transitiva glob depreciada; revisar antes de liberação.
- Fase 3: extração da fonte demonstrativa para DemoPortalSource, sem alterar JSX das 17 rotas ou CSS. Reset de cenário passa a atualizar dados, responsáveis e follow-ups atomicamente em memória. A fonte continua exclusivamente fictícia.
- Fase 4 (rascunho): portalAccess estabelece interseção entre identidade autenticada e grants explícitos. Não autentica nem autoriza servidor; ainda não está ligado ao demo. Nega novos papéis sem contrato validado; não substitui a política oficial.
- Próximos gates: CI dos novos testes, regressão em navegador, definir contrato e validar autorização real do gateway; não hidratar a interface com a projeção parcial anterior (faltam presenças nominais, campos necessários e vários módulos). Nenhum banco ou deploy alterado.

- Fase 3/4: CI 49816944257 aprovada, incluindo os cinco testes do adaptador e da política de acesso.
- Fase 5: auditoria somente leitura do projeto independente multiplica-plus-85-teste. Encontrada função pública mp85_real_readonly, wrapper do schema multiplica_beta85_lab; permite somente autenticação e allowlist de preview (um leitor habilitado); não autentica papel e departamento do Multiplica. Verificado que anon e authenticated não têm SELECT/INSERT/UPDATE/DELETE na tabela mp_entities. Teste negativo com transação READ ONLY: papel authenticated sem identidade não conseguiu executar a consulta protegida. A tabela da cópia contém registros reais e fixtures anteriores; não consultar payload diretamente e nunca retornar credenciais. A função já exclui IDs beta85-lab e traz somente projeção resumida; presenças nominais, responsáveis, contatos, aniversários, histórico de cuidado e papéis ainda indisponíveis. Não alterar o banco nem usar essa projeção como AppDatabase.
- Adicionado ReadonlyPilotProjection com validação estrita da projeção RPC, detecção de credencial/campo inesperado, ids sintéticos e duplicados, valores inválidos; dados faltantes ficam indisponíveis (não zero). Não conecta rede nem é inicializado pela aplicação; transport e autenticação efetivos ainda pendentes. Seis testes com fixtures; sem leitura de dados pessoais para testes.
- Fase 2/9: CI passa a executar browser headless em 17 telas desktop e mobile de 390px, com verificação de navegação, perfis, erros, ausência de chamadas de API, overflow e evidências de telas fictícias. Ainda não é comparação pixel a pixel com a versão original nem teste em aparelho real; revisar artefatos.
- Vercel: consulta da URL de referência retornou 404 no conector, e listagem do time pessoal não retornou os projetos. Nenhuma publicação, alias ou configuração alterada. Gate permanece bloqueado até obter acesso confirmado ao projeto separado.
