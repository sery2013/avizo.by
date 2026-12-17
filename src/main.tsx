import React from 'react'
import ReactDOM from 'react-dom/client'
import { App } from './App'
import { AppErrorBoundary } from './components/AppErrorBoundary'
import { applyTheme } from './lib/theme'
import { registerServiceWorker } from './lib/swUpdate'
import './index.css'
import './theme-mirror.css'

const DARK_VARIANTS = ['graphite', 'teal', 'plum']
const params = new URLSearchParams(window.location.search)
const variant = params.get('theme')
if (variant && DARK_VARIANTS.includes(variant)) {
  document.documentElement.classList.add(`t-${variant}`)
}
applyTheme(params.get('dark') === '1' ? 'dark' : undefined)

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </React.StrictMode>,
)

registerServiceWorker()
