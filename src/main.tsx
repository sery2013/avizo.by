import React from 'react'
import ReactDOM from 'react-dom/client'
import { App } from './App'
import { AppErrorBoundary } from './components/AppErrorBoundary'
import { applyTheme } from './lib/theme'
import { setupNativeShell } from './lib/native'
import { registerServiceWorker } from './lib/swUpdate'
import './index.css'
import './theme-mirror.css'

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
