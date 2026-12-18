/**
 * Служебный работник обновляется в фоне, но открытую вкладку не перезагружает.
 * Внизу появляется маленькая плашка «Обновить»: человек сам решает, когда перезагрузиться,
 * и не теряет место, на котором стоял. Плашку можно закрыть, тогда до конца сеанса не мешает.
 */
const DISMISS_KEY = 'avizo.updatePrompt.dismissed'

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return

  let waiting: ServiceWorker | null = null
  let prompt: HTMLElement | null = null

  const dismissed = () => {
    try {
      return sessionStorage.getItem(DISMISS_KEY) === '1'
    } catch {
      return false
    }
  }

  const dismiss = () => {
    try {
      sessionStorage.setItem(DISMISS_KEY, '1')
    } catch {
      // приватный режим: просто закроем плашку
    }
    prompt?.remove()
    prompt = null
  }

  const showPrompt = (worker: ServiceWorker) => {
    waiting = worker
    if (prompt || !document.body || dismissed()) return

    const box = document.createElement('div')
    box.className = 'update-toast'
    box.setAttribute('role', 'status')
    box.style.cssText = [
      'position:fixed',
      'left:50%',
      'bottom:84px',
      'transform:translateX(-50%)',
      'z-index:2147483000',
      'display:flex',
      'align-items:center',
      'gap:8px',
      'padding:6px 6px 6px 12px',
      'border-radius:9999px',
      'background:#0f172a',
      'color:#fff',
      'font:500 12px/1.2 system-ui,sans-serif',
      'box-shadow:0 8px 22px rgba(15,23,42,.22)',
      'max-width:calc(100vw - 24px)',
    ].join(';')

    const text = document.createElement('span')
    text.textContent = 'Вышло обновление'

    const apply = document.createElement('button')
    apply.type = 'button'
    apply.className = 'update-toast-apply'
    apply.textContent = 'Обновить'
    apply.style.cssText = [
      'border:0',
      'border-radius:9999px',
      'padding:5px 10px',
      'background:#2563eb',
      'color:#fff',
      'font:600 12px/1.2 system-ui,sans-serif',
      'cursor:pointer',
    ].join(';')
    apply.addEventListener('click', () => {
      waiting?.postMessage({ type: 'SKIP_WAITING' })
      prompt?.remove()
      prompt = null
    })

    const close = document.createElement('button')
    close.type = 'button'
    close.className = 'update-toast-close'
    close.setAttribute('aria-label', 'Скрыть')
    close.textContent = '✕'
    close.style.cssText = [
      'border:0',
      'background:transparent',
      'color:rgba(255,255,255,.65)',
      'font:500 13px/1 system-ui,sans-serif',
      'cursor:pointer',
      'padding:4px 6px',
    ].join(';')
    close.addEventListener('click', dismiss)

    box.append(text, apply, close)
    prompt = box
    document.body.append(box)
  }

  // Приходит только после нажатия «Обновить», поэтому перезагрузка здесь ожидаемая.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    window.location.reload()
  })

  const track = (registration: ServiceWorkerRegistration) => {
    if (registration.waiting && navigator.serviceWorker.controller) showPrompt(registration.waiting)
    registration.addEventListener('updatefound', () => {
      const installing = registration.installing
      if (!installing) return
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed' && navigator.serviceWorker.controller) showPrompt(installing)
      })
    })
  }

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, {
        scope: import.meta.env.BASE_URL,
        updateViaCache: 'none',
      })
      .then(track)
      .catch((error) => console.warn('SW registration failed:', error))
  })
}
