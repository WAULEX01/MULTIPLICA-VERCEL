// 8.5 lab only: test project pinned, no production env fallback.
import { createClient, type RealtimeChannel } from '@supabase/supabase-js';
import { BETA_TEST_URL, isBetaLabOrigin, isBetaLabRequest } from './betaLabConfig';
const TEST_PUBLISHABLE_KEY = 'sb_publishable_GnPEA1Ox4HqVlSmOER-zFw_miBnr6AH';
let legacyToken = '';
let expiresAt = 0;
export const isSupabaseConfigured = () => typeof window !== 'undefined' && isBetaLabOrigin(window.location.hostname);
const guardedFetch: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (!isSupabaseConfigured() || !isBetaLabRequest(url)) throw new Error('BETA_NETWORK_BLOCKED');
  return globalThis.fetch(input, { ...init, redirect: 'error', cache: 'no-store' });
};
export const supabase = createClient(BETA_TEST_URL, TEST_PUBLISHABLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  global: { fetch: guardedFetch },
});
export const getMultiplicaSessionToken = () => expiresAt > Date.now() ? legacyToken : '';
export const assertSessionToken = () => {
  const token = getMultiplicaSessionToken();
  if (!token) throw new Error('SESSION_INVALID');
  return token;
};
export async function openBetaLab(email: string, password: string) {
  if (!isSupabaseConfigured()) throw new Error('BETA_ORIGIN_BLOCKED');
  legacyToken = ''; expiresAt = 0;
  const { data: auth, error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (authError || !auth.session) return null;
  try {
    const { data, error } = await supabase.rpc('mp85_lab_rpc', { p_action: 'open', p_payload: {} });
    if (error || !data?.ok || data?.mode !== 'synthetic-read-only' || !String(data?.personId || '').startsWith('beta85-lab-')) throw new Error('BETA_ACCESS_DENIED');
    if (typeof data.sessionToken !== 'string' || data.sessionToken.length !== 64) throw new Error('BETA_INVALID_TOKEN');
    const deadline = Math.min(Date.parse(data.expiresAt), auth.session.expires_at ? auth.session.expires_at * 1000 : 0);
    if (!Number.isFinite(deadline) || deadline <= Date.now()) throw new Error('BETA_SESSION_INVALID');
    legacyToken = data.sessionToken;
    expiresAt = deadline;
    // Original App receives an inoffensive marker only; JWT and legacy token remain in memory.
    return { code: String(data.code), role: data.role, name: String(data.name), department: data.department || undefined, personId: String(data.personId), sessionToken: 'beta-lab-memory-only' };
  } catch (error) {
    await closeBetaLab();
    throw error;
  }
}
export async function closeBetaLab() {
  legacyToken = ''; expiresAt = 0;
  try { await supabase.auth.signOut({ scope: 'local' }); } catch {}
}
export const subscribeToRevisionSignal = (_onRevision:(revision:number)=>void):RealtimeChannel =>
  supabase.channel('beta-lab-no-subscribe');
