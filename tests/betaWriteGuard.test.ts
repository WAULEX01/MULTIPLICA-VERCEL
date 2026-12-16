import { describe, expect, it } from 'vitest';
import { betaWriteBlockReason, assertBetaWriteSafe, type BetaOperation } from '../src/services/betaWriteGuard';
const update = (overrides: Partial<BetaOperation> = {}): BetaOperation => ({type:'people',itemId:'p1',operation:'UPDATE',baseVersion:4,patch:{name:'Exemplo'},...overrides});
describe('Beta 8.5 protective write barrier',()=>{
  it('accepts explicit new member and one field edit',()=>{
    expect(betaWriteBlockReason([update({operation:'CREATE',baseVersion:0,patch:{id:'p1',name:'Exemplo'}})])).toBeNull();
    expect(betaWriteBlockReason([update()])).toBeNull();
  });
  it('rejects implicit and explicit deletions, including queued tombstones',()=>{
    for(const op of [update({operation:'DELETE'}),update({patch:{deleted:true}}),update({data:{deleted:true}}),update({operation:'CREATE',baseVersion:0,patch:{deleted:true}})]) expect(()=>assertBetaWriteSafe([op])).toThrow();
  });
  it('blocks full records and unversioned updates',()=>{
    for(const op of [update({patch:{id:'p1',name:'stale'}}),update({patch:undefined}),update({baseVersion:0}),update({baseVersion:NaN}),update({operation:undefined})]) expect(()=>assertBetaWriteSafe([op])).toThrow();
  });
  it('allows presence additions, not replacements or removals during initial homologation',()=>{
    const call=update({type:'attendances',patch:{presentIdsAdd:['p2'],presentIdsRemove:[]}});
    expect(betaWriteBlockReason([call])).toBeNull();
    expect(betaWriteBlockReason([{...call,patch:{presentIds:['p2']}}])).not.toBeNull();
    expect(betaWriteBlockReason([{...call,patch:{presentIdsRemove:['p2']}}])).not.toBeNull();
  });
  it('blocks suspicious batches and duplicate targets without mutating queue',()=>{
    const batch=Array.from({length:4},(_,i)=>update({itemId:'p'+i}));
    const before=JSON.stringify(batch);
    expect(betaWriteBlockReason(batch)).toBe('BETA_PEOPLE_BATCH');
    expect(JSON.stringify(batch)).toBe(before);
    expect(betaWriteBlockReason([update(),update()])).toBe('BETA_DUPLICATE_TARGET');
    expect(betaWriteBlockReason(Array.from({length:31},(_,i)=>update({itemId:String(i),type:'activityLogs'})))).toBe('BETA_BATCH_LIMIT');
  });
});
