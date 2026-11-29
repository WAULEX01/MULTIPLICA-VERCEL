// @ts-nocheck
// SECURITY: v8.5 isolated preview ONLY. No Supabase project URL, key or
// authenticated session is allowed here. The production branch is untouched.
import { createClient, type RealtimeChannel } from '@supabase/supabase-js';

const PREVIEW_DISABLED_URL = 'https://preview-offline.invalid';
const PREVIEW_DISABLED_KEY = 'no-supabase-project-in-this-preview';
const denyRemote = async ():Promise<never> => {
  throw new Error('PREVIEW_DEMO_NETWORK_DISABLED');
};
export const isSupabaseConfigured = () => false;
export const supabase = createClient(PREVIEW_DISABLED_URL, PREVIEW_DISABLED_KEY, {
  auth: { persistSession:false, autoRefreshToken:false, detectSessionInUrl:false },
  global: { fetch: denyRemote },
  realtime: { params: { eventsPerSecond:1 } },
});
export const getMultiplicaSessionToken = () => '';
export const assertSessionToken = ():never => {
  throw new Error('PREVIEW_DEMO_NO_OFFICIAL_SESSION');
};
export const subscribeToRevisionSignal = (_onRevision:(revision:number)=>void):RealtimeChannel => {
  // Do not subscribe: avoids WebSocket connections and revision listeners.
  return supabase.channel('preview-sandbox-disabled-no-subscribe');
};
