import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './styles/multiplica-typeui.css'
import './styles/v823-production-layout.css'
import './styles/mobile-performance-v823.css'
import './styles/desktop-performance-v823.css'
import './styles/professor-plus-skin-v823.css'
import './styles/aurora-v85-preview.css'
import './styles/portal-ebd-inspired-v85.css'
import './styles/ebd-portal-structure-v85.css'
import './styles/ebd-phase3-radar-reports-v85.css'
import './styles/beta-layout-v85.css'
import { isBetaLabOrigin } from './services/betaLabConfig'

// Refuse to mount the application or access storage at any non-lab origin.
const root = createRoot(document.getElementById('root')!);
if (!isBetaLabOrigin(window.location.hostname)) {
  root.render(<main style={{ padding: '2rem', maxWidth: 540, margin: 'auto' }}><h1>Multiplica Plus 8.5 Beta</h1><p>Ambiente isolado: endereço ainda não autorizado para homologação. A versão oficial permanece independente.</p></main>);
} else if (new URLSearchParams(window.location.search).get('consulta') === 'real') {
  void import('./views/RealReadOnlyView').then(({RealReadOnlyView}) => root.render(<StrictMode><RealReadOnlyView /></StrictMode>)).catch(()=>root.render(<main role="alert">Consulta de homologação indisponível.</main>));
} else {
  void import('./App.tsx').then(({ default: App }) => {
    void import('./mobileUxEnhancements.ts');
    void import('./mobileSectionNavigator.ts');
    root.render(<StrictMode><App /></StrictMode>);
  }).catch(() => root.render(<main role="alert">Não foi possível iniciar o laboratório 8.5.</main>));
}
