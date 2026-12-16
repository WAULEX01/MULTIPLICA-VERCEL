// Phase 3: data and local demo actions separated from the original portal UI.
import { useReducer } from 'react';
import type { AppDatabase } from '../services/db';
import type { DemoFollowup } from './PreviewDepartmentFollowup';
import type { DemoResponsibilities } from './PreviewResponsibilities';
import { expandDemoDatabase, type DemoSize } from './PreviewLoadScenario';

export interface DemoPortalData {
  readonly mode: 'demo';
  db: AppDatabase;
  followups: DemoFollowup[];
  responsibilities: DemoResponsibilities;
  demoSize: DemoSize;
}
export type DemoPortalAction =
  | { type: 'replace-demo'; db: AppDatabase }
  | { type: 'followup-demo'; entry: DemoFollowup }
  | { type: 'responsibilities-demo'; assignments: DemoResponsibilities }
  | { type: 'reset-demo'; db: AppDatabase; size: DemoSize };

export function newDemoPortalData(db:AppDatabase,size:DemoSize=24):DemoPortalData {
  return {mode:'demo',db,followups:[],responsibilities:{},demoSize:size};
}
export function reduceDemoPortalData(state:DemoPortalData,action:DemoPortalAction):DemoPortalData {
  switch(action.type){
    case 'replace-demo':return {...state,db:action.db};
    case 'followup-demo':return {...state,followups:[action.entry,...state.followups]};
    case 'responsibilities-demo':return {...state,responsibilities:action.assignments};
    case 'reset-demo':return newDemoPortalData(action.db,action.size);
    default:throw new Error('UNKNOWN_DEMO_ACTION');
  }
}
// This source intentionally has no auth, fetch, cache, or official write adapter.
export function useDemoPortalSource(createExamples:()=>AppDatabase){
  const [state,dispatch]=useReducer(reduceDemoPortalData,createExamples,create=>newDemoPortalData(create()));
  return {
    ...state,
    replaceDemo:(db:AppDatabase)=>dispatch({type:'replace-demo',db}),
    addDemoFollowup:(entry:DemoFollowup)=>dispatch({type:'followup-demo',entry}),
    setDemoResponsibilities:(assignments:DemoResponsibilities)=>dispatch({type:'responsibilities-demo',assignments}),
    resetDemo:(size:DemoSize=24)=>dispatch({type:'reset-demo',db:expandDemoDatabase(createExamples(),size),size}),
  };
}
