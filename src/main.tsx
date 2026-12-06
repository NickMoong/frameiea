import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@xyflow/react/dist/style.css'
import './index.css'
import App from './App'
import { ErrorBoundary } from '@/components/ErrorBoundary'

try {
  document.documentElement.lang =
    window.localStorage.getItem('frameiea:lang') === 'ko' ? 'ko' : 'en'
} catch {
  document.documentElement.lang = 'en'
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
