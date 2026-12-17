# Multiplica Plus 9.0 — Portal EBD | IEAD-JOTA

**Linha única de desenvolvimento escolhida em 16/12/2026.** A versão 8.4 continua em produção no domínio oficial. A 9.0 deriva integralmente da interface Portal EBD e da integração protegida realizada na 8.5 Original.

## Ambiente e segurança

- Branch de desenvolvimento: `integracao/v9.0-portal-ebd`.
- Produção: `main` e banco oficial permanecem separados e intocados.
- A demonstração inicia em `src/main.tsx` / `PreviewDemoApp`, com dados inteiramente fictícios, sem registro de service worker ou conexão com o banco oficial.
- O piloto autenticado de resumo real é isolado em `pilot-v85/`, com a cópia de homologação existente. Os nomes de diretório, RPC, armazenamento, schema e contratos antigos são mantidos por compatibilidade; não são outras versões ativas.
- Não publicar pelo projeto oficial. O deploy Git e o build automático da Vercel na raiz continuam bloqueados.
- Não alterar a geração de dados, schema, sincronismo, permissões ou registros do oficial; nenhuma escrita em dados reais antes de backup e restauração comprovados.

## Desenvolvimento e validação

Node.js 24. Instale dependências somente no ambiente isolado, então use `npm run dev` para a demonstração e `npm run build` para os testes/build locais. A CI da 9.0 valida TypeScript, regras de segurança, 17 telas desktop/mobile, o piloto autenticado simulado, SQL descartável e a fila local.

**Plano atual**: [PLANO-DIRETOR-V90.md](docs/PLANO-DIRETOR-V90.md).
O histórico detalhado e o protocolo de proteção estão em [PLANO-DIRETOR-V85-ORIGINAL.md](docs/PLANO-DIRETOR-V85-ORIGINAL.md) e [PROTECAO-DADOS-V85.md](docs/PROTECAO-DADOS-V85.md). Documentos históricos não autorizam operar uma versão anterior nem substituir a produção.
