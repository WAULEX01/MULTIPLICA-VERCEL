// Beta lab: loopback plus the exact independent hostname shown in the user's Vercel dashboard.
export const BETA_TEST_URL = 'https://bbhqzjghgcvxftfhdvdy.supabase.co';
export const BETA_LAB_GENERATION = 'beta85-lab-bbhqzjghgcvxftfhdvdy';
export function isBetaLabOrigin(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === 'project-87jnu.vercel.app';
}
export function isBetaLabRequest(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.origin === BETA_TEST_URL && [
      '/auth/v1/token', '/auth/v1/logout', '/rest/v1/rpc/mp85_lab_rpc', '/rest/v1/rpc/mp85_real_readonly'
    ].includes(parsed.pathname);
  } catch { return false; }
}
