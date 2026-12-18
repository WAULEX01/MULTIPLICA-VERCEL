import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('estrutura visual do Portal EBD', () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  const shell = readFileSync('src/styles/portal-95-bridge.css', 'utf8');
  it('usa grupos de navegação com títulos compactos e controles acessíveis', () => {
    expect(app).toContain('className="preview-demo-sidebar-list"');
    expect(app).toContain('<h3>{group.label}</h3>');
    expect(app).toContain('aria-label="Abrir controles do aplicativo"');
    expect(shell).toContain('.mp95-live-shell .mp85-nav-group h3');
  });
  it('mantém as telas ligadas aos componentes de apresentação do portal', () => {
    for (const [view, marker] of [
      ['PeopleListView','ebd-people-overview'], ['AttendanceView','ebd-attendance-summary'],
      ['RadarView','ebd-radar-overview'], ['ReportsView','ebd-reports-overview']
    ]) expect(readFileSync('src/views/' + view + '.tsx','utf8')).toContain(marker);
  });
});
