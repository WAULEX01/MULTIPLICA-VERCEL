import { StrictMode, Suspense, lazy } from 'react'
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
import './styles/preview-sandbox-v85.css'
import './styles/preview-departments-v85.css'
import './styles/preview-complementary-v85.css'
import './styles/preview-polish-v85.css'
import './styles/portal-95-bridge.css'
import './mobileUxEnhancements.ts'
import './mobileSectionNavigator.ts'
const App = lazy(() => import('./App.tsx'))
import { WelcomeOverlay } from './components/WelcomeOverlay'

// Aplica o tema salvo (dia/noite) antes do React montar, evitando flash de tema errado
(function applySavedTheme() {
  try {
    const saved = localStorage.getItem('theme');
    if (saved === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
  } catch (e) {
    // localStorage indisponível — mantém o tema claro padrão
  }
})();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <><WelcomeOverlay /><Suspense fallback={<div role="status" style={{ padding: 24 }}>Preparando o Multiplica Plus…</div>}><App /></Suspense></>
  </StrictMode>,
)
