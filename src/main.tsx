import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@xyflow/react/dist/style.css'
import './index.css'
import App from './App'
import { initAnalytics } from '@/adapters/analytics'
import { registerOfflineServiceWorker } from '@/adapters/pwa'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { getInitialLang } from '@/i18n'

initAnalytics()
registerOfflineServiceWorker()

document.documentElement.lang = getInitialLang()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
