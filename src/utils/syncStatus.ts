/** A recent server response is evidence of connectivity, not of full convergence. */
export function syncStatus(input: {online: boolean; syncing: boolean; pending: boolean; lastResponse: string; error: boolean; now: number}) {
  if (!input.online) return {label: 'Offline', color: '#ef4444', detail: 'Sem conexão neste aparelho'};
  if (input.pending) return {label: 'Pendente', color: '#f97316', detail: 'Há alterações locais aguardando confirmação'};
  if (input.syncing) return {label: 'Sincronizando', color: '#f97316', detail: 'Enviando alterações'};
  if (input.error) return {label: 'Sem confirmação', color: '#f97316', detail: 'A última consulta ao banco falhou'};
  const timestamp = Date.parse(input.lastResponse);
  if (!Number.isFinite(timestamp) || timestamp > input.now || input.now - timestamp > 90000)
    return {label: 'Sem confirmação', color: '#f97316', detail: 'Aguardando resposta recente do banco'};
  return {label: 'Banco respondeu', color: '#22c55e', detail: 'O banco respondeu recentemente; isso não confirma uma conferência integral dos dados'};
}
