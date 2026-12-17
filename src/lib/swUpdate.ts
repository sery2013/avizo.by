/**
 * Служебный работник обновляется в фоне, но открытую вкладку не перезагружает.
 * Вместо этого внизу появляется кнопка «Обновить»: человек сам решает, когда перезагрузиться,
 * и не теряет место, на котором стоял.
 */
export function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return

  let waiting: ServiceWorker | null = null
  let prompt: HTMLElement | null = null

  const showPrompt = (worker: ServiceWorker) => {
    waiting = worker
    if (prompt || !document.body) return
    prompt = document.createElement('div')
    prompt.setAttribute('role', 'status')
    prompt.style.cssText = [
      'position:fixed',
      'left:50%',
      'bottom:18px',
      'transform:translateX(-50%)',
      'z-index:2147483000',
      'display:flex',
      'align-items:center',
      'gap:10px',
      'padding:8px 10px 8px 14px',
      'border-radius:9999px',
      'background:#0f172a',
      'color:#fff',
      'font:500 13px/1.2 system-ui,sans-serif',
      'box-shadow:0 10px 30px rgba(15,23,42,.28)',
      'max-width:calc(100vw - 24px)',
    ].join(';')
    const text = document.createElement('span')
    text.textContent = 'Есть обновление'
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = 'Обновить'
    button.style.cssText = [
      'border:0',
      'border-radius:9999px',
      'padding:6px 12px',
      'background:#2563eb',
      'color:#fff',
      'font:600 13px/1.2 system-ui,sans-serif',
      'cursor:pointer',
    ].join(';')
    button.addEventListener('click', () => {
      waiting?.postMessage({ type: 'SKIP_WAITING' })
      prompt?.remove()
      prompt = null
    })
    prompt.append(text, button)
    document.body.append(prompt)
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
