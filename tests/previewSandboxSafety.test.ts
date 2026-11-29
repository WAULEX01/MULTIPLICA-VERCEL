import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const source = (relative:string) =>
  readFileSync(new URL('../' + relative, import.meta.url), 'utf8');

describe('8.5 preview isolation - never allow production mutations', () => {
  it('boots the synthetic-data shell, NOT the production App', () => {
    const entry = source('src/main.tsx');
    expect(entry).toContain("import PreviewDemoApp from './preview/PreviewDemoApp.tsx'");
    expect(entry).toContain('<PreviewDemoApp />');
    expect(entry).not.toContain("import App from './App.tsx'");
  });
  it('does not import auth, production cache, or sync engine into the demo shell', () => {
    const demo = source('src/preview/PreviewDemoApp.tsx');
    expect(demo).toContain('createPreviewDemoDatabase');
    expect(demo).toContain('DEMO_SESSION');
    expect(demo).not.toMatch(/from ['"].*services\/(api|supabase|syncEngine|localPersistence|release)['"]/);
    expect(demo).not.toMatch(/\\blocalStorage\\s*\\./);
    expect(demo).not.toMatch(/\\bsessionStorage\\s*\\./);
    expect(demo).not.toContain('saveDB(');
    expect(demo).not.toContain('initializeDB');
    expect(demo).not.toContain('apiPushPatches');
  });
  it('blocks browser external API requests and service worker auto-registration', () => {
    const html = source('index.html');
    expect(html).toContain("connect-src 'none'");
    expect(html).toContain("form-action 'self'");
    expect(html).not.toContain("serviceWorker.register");
    expect(html).not.toContain('preloadAppViews.ts');
  });
  it('does not contain a live Supabase project endpoint or publishable key', () => {
    const disabled = source('src/services/supabase.ts');
    expect(disabled).toContain('preview-offline.invalid');
    expect(disabled).toContain('PREVIEW_DEMO_NETWORK_DISABLED');
    expect(disabled).not.toContain('qaaijdopbuhcfsuvtaew');
    expect(disabled).not.toContain('sb_publishable_');
    expect(disabled).not.toContain('VITE_SUPABASE_URL');
    expect(disabled).toContain('isSupabaseConfigured = () => false');
  });
  it('blocks all centralized RPC, upload and calendar APIs', () => {
    const api = source('src/services/api.ts');
    expect(api).toContain('assertPreviewOffline(): never');
    for (const signature of [
      "const rpc = async",
      "export async function apiUploadMedia",
      "export async function apiGetCalendarSettings",
      "export async function apiSaveCalendarSettings",
      "export async function apiProxyIcs",
    ]) {
      const start = api.indexOf(signature);
      expect(start).toBeGreaterThan(-1);
      expect(api.slice(start, start + 230)).toContain('assertPreviewOffline();');
    }
  });
});
