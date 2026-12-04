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
import PreviewDemoApp from './preview/PreviewDemoApp.tsx'
import './styles/preview-sandbox-v85.css'
import './styles/preview-departments-v85.css'
import './styles/preview-complementary-v85.css'
import './styles/preview-polish-v85.css'

// Preview is stateless: never read shared app preferences or session storage.
document.documentElement.removeAttribute('data-theme');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PreviewDemoApp />
  </StrictMode>,
)
