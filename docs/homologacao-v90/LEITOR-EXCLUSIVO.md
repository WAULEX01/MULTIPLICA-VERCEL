# 9.0 — Proposta de leitor exclusivo de resumo (não aplicada)

## Risco observado
A função agregada 8.5 invoker depende da função nominal anterior; o leitor já autorizado pode consultar diretamente a projeção nominal. Não modificar os acessos anteriores, nem ampliar a allowlist antiga. O novo leitor da 9.0 precisa ser uma identidade distinta, verificada e autorizada exclusivamente para totais.

## Estratégia conservadora
- Tabela nova e privada contendo uma única linha de totais tipados; nenhuma coluna nominal, telefone, endereço ou presença individual. Uma allowlist nova separada autoriza somente identidades permanentes, verificadas pelo UID e alegação is_anonymous do JWT. RLS em ambas e SELECT limitado; nenhum INSERT/UPDATE/DELETE/TRUNCATE para clientes.
- RPC nova invoker, sem SECURITY DEFINER e sem consultar a tabela nominal; contrato agregado compatível com o parser do piloto. Leitor sem permissão, inativo, anônimo ou sem resumo é negado, nunca recebe zero fictício.
- Atualização administrativa e explícita da projeção apenas na cópia; não é polling, trigger ou escrita nos registros da igreja. A consulta do navegador não força a atualização da fonte. Antes de publicar, mostrar claramente data do último registro e da atualização da cópia se disponível.
- Nesta fase: prova em Postgres descartável `teste-leitor-exclusivo.sql`, com identidades e registros exclusivamente fictícios. A guarda recusa qualquer banco contendo public.mp_entities. O piloto atual continua inalterado; não apontar para a nova RPC antes de revisão e autorização reais.
- A consulta administrativa READ ONLY na cópia em 16/12/2026 verificou 667 cadastros, 592 status ativo, 7 departamentos, 247 chamadas, 5 sem departamento, 177 eventos, 0 IDs inválidos/duplicados, revisão 19717. Números da cópia, não de produção. Foram consultadas somente contagens agregadas; nenhum dado nominal retornado.
- Antes de aplicar uma migração específica da cópia: confirmar ID e schemas expostos, revisão de privilégios e RLS, fingerprint completo antes/depois, teste negativo real com identidade separada que não esteja autorizada nas funções nominais antigas, autenticação positiva por canal seguro e revogação efetiva do novo leitor. Não criar novos usuários ou ampliar permissões sem autorização específica; sem custo extra. O backup integral/restauração verificada continua obrigatório antes de futura gravação em dados reais. Não usar o banco oficial em nenhuma etapa.

Referências técnicas: documentação Supabase de RLS (https://supabase.com/docs/guides/database/postgres/row-level-security) e funções com SECURITY INVOKER. A prova não substitui verificação do JWT real e configuração Data API nem certifica os acessos existentes.
