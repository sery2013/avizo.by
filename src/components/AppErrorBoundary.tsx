import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  failed: boolean
}

// Последний рубеж: если страница падает при отрисовке, человек видит объяснение
// и кнопку, а не белый экран.
export class AppErrorBoundary extends Component<Props, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App crashed:', error, info.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children

    return (
      <div className="mx-auto flex min-h-[100svh] w-full max-w-[480px] flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="text-[17px] font-bold text-slate-900">Страница не открылась</p>
        <p className="text-[13.5px] leading-relaxed text-slate-500">
          Что-то пошло не так на нашей стороне. Обновите страницу, обычно этого хватает.
        </p>
        <button type="button" className="btn-primary mt-1" onClick={() => window.location.reload()}>
          Обновить страницу
        </button>
        <a href="/" className="text-[12.5px] font-medium text-brand-600 hover:underline">
          Вернуться на главную
        </a>
      </div>
    )
  }
}
