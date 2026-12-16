// Beta-only defense in depth. Never changes or clears the outbox.
export interface BetaOperation {
  type: string;
  itemId: string;
  operation?: 'CREATE' | 'UPDATE' | 'DELETE';
  patch?: Record<string, unknown>;
  data?: { deleted?: unknown };
  baseVersion?: number;
}
const entities = new Set(['people','attendances','departments','goals','pastoralLogs','weeklyMissions','specialMissions','messageHistory','events','activityLogs']);
export function betaWriteBlockReason(operations: readonly BetaOperation[]): string | null {
  const targets = new Set<string>();
  let people = 0, departments = 0, attendanceUpdates = 0;
  if (operations.length > 30) return 'BETA_BATCH_LIMIT';
  for (const op of operations) {
    if (!entities.has(op.type) || !op.itemId || !op.patch || typeof op.patch !== 'object' || Array.isArray(op.patch)) return 'BETA_INVALID_PATCH';
    if (op.operation !== 'CREATE' && op.operation !== 'UPDATE') return 'BETA_DELETE_OR_UNKNOWN_OPERATION';
    if (op.data?.deleted || op.patch.deleted) return 'BETA_TOMBSTONE';
    if (!Number.isSafeInteger(op.baseVersion) || (op.baseVersion ?? -1) < 0 || (op.operation === 'CREATE' && op.baseVersion !== 0) || (op.operation === 'UPDATE' && op.baseVersion === 0)) return 'BETA_INVALID_BASE_VERSION';
    if (Object.keys(op.patch).length === 0) return 'BETA_EMPTY_PATCH';
    if (op.operation === 'UPDATE' && ('id' in op.patch || 'version' in op.patch || 'updatedAt' in op.patch || 'updatedBy' in op.patch)) return 'BETA_FULL_RECORD_OR_IDENTITY_PATCH';
    if (op.type === 'attendances' && ('presentIds' in op.patch || ('presentIdsRemove' in op.patch && (!Array.isArray(op.patch.presentIdsRemove) || op.patch.presentIdsRemove.length > 0)))) return 'BETA_ATTENDANCE_REPLACEMENT_OR_REMOVAL';
    const target = op.type + ':' + op.itemId;
    if (targets.has(target)) return 'BETA_DUPLICATE_TARGET';
    targets.add(target);
    if (op.type === 'people' && ++people > 3) return 'BETA_PEOPLE_BATCH';
    if (op.type === 'departments' && ++departments > 1) return 'BETA_DEPARTMENT_BATCH';
    if (op.type === 'attendances' && ++attendanceUpdates > 1) return 'BETA_ATTENDANCE_BATCH';
  }
  return null;
}
export function assertBetaWriteSafe(operations: readonly BetaOperation[]): void {
  const reason = betaWriteBlockReason(operations);
  if (reason) throw new Error(reason);
}
