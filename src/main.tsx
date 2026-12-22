import React from 'react'
import ReactDOM from 'react-dom/client'
import { App } from './App'
import { AppErrorBoundary } from './components/AppErrorBoundary'
import { applyTheme } from './lib/theme'
import { setupNativeShell } from './lib/native'
import { registerServiceWorker } from './lib/swUpdate'
import './index.css'
import './theme-mirror.css'

// Демо-копия живёт в /preview/: GitHub Pages отдаёт 404.html на любой глубокий
// адрес, поэтому путь запоминается там и восстанавливается здесь.
const base = import.meta.env.BASE_URL
if (base !== '/') {
  const pending = sessionStorage.getItem('preview-path')
  if (pending) {
    sessionStorage.removeItem('preview-path')
    window.history.replaceState(null, '', base.replace(/\/$/, '') + pending)
  }
}

const params = new URLSearchParams(window.location.search)
applyTheme(params.get('dark') === '1' ? 'dark' : undefined)

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </React.StrictMode>,
)

setupNativeShell()
registerServiceWorker()
