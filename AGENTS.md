# Multiplica Plus 9.0 — instruções do repositório nesta linha

- A linha ativa é `integracao/v9.0-portal-ebd`. Antes de editar, leia `docs/PLANO-DIRETOR-V90.md` e `docs/PROTECAO-DADOS-V85.md`.
- Preserve a interface Portal EBD e use os testes de referência. Não retome Aurora ou Beta.
- `main`, versão oficial 8.4, domínio, projeto Vercel oficial e banco oficial não podem ser alterados pela linha 9.0. Não mescle main, não promova nem autorize deploy automático da raiz. Mantenha nomes técnicos legados quando forem contratos, identificadores de cache/armazenamento, diretórios ou RPC.
- Não execute DDL/DML, mexa em permissões, chaves, dados reais ou sincronismo do oficial. Para homologação, use somente a cópia independente com o contrato de acesso aprovado; qualquer futura escrita requer backup integral com restauração verificada e fixtures sintéticas isoladas.
- Não exponha credenciais, registre sessões reais, habilite serviços pagos ou publique sem conferir destino e gates. Valide cada mudança na CI e registre resultado no plano atual.
