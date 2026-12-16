import { describe, expect, it } from 'vitest';
import { BETA_TEST_URL, isBetaLabOrigin, isBetaLabRequest } from '../src/services/betaLabConfig';
describe('isolated laboratory connection', () => {
  it('accepts only loopback and the dedicated lab hostname', () => {
    expect(isBetaLabOrigin('localhost')).toBe(true);
    expect(isBetaLabOrigin('127.0.0.1')).toBe(true);
    expect(isBetaLabOrigin('project-87jnu.vercel.app')).toBe(true);
    expect(isBetaLabOrigin('project-87jnu.vercel.app.evil.example')).toBe(false);
    for (const host of ['www.multiplicaplus.com.br','multiplicaplus.com.br','example.vercel.app']) expect(isBetaLabOrigin(host)).toBe(false);
  });
  it('allows only test project authentication and gated RPC', () => {
    for (const path of ['/auth/v1/token?grant_type=password','/auth/v1/logout','/rest/v1/rpc/mp85_lab_rpc','/rest/v1/rpc/mp85_real_readonly']) expect(isBetaLabRequest(BETA_TEST_URL+path)).toBe(true);
  });
  it('blocks production, raw and legacy endpoints', () => {
    expect(isBetaLabRequest('https://qaaijdopbuhcfsuvtaew.supabase.co/rest/v1/rpc/mp85_lab_rpc')).toBe(false);
    expect(isBetaLabRequest(BETA_TEST_URL+'/rest/v1/rpc/mp_sync_push')).toBe(false);
    expect(isBetaLabRequest(BETA_TEST_URL+'/rest/v1/mp_entities')).toBe(false);
    expect(isBetaLabRequest(BETA_TEST_URL+'.evil.example/rest/v1/rpc/mp85_lab_rpc')).toBe(false);
    expect(isBetaLabRequest('not-a-url')).toBe(false);
  });
});
