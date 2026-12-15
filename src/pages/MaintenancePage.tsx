import { useEffect } from 'react'

const DEFAULT_TEXT = 'Обычно это занимает 15-30 минут'

/** Заглушка на время работ: пользователи видят её, администратор - обычный сайт. */
export function MaintenancePage({ text }: { text?: string | null }) {
  useEffect(() => {
    document.title = 'Avizo BY - технические работы'
  }, [])

  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-50">
      <div className="pointer-events-none absolute inset-0 select-none" aria-hidden>
        <div className="absolute inset-0 bg-[radial-gradient(1200px_600px_at_50%_-10%,#dbeafe_0%,transparent_60%),radial-gradient(800px_500px_at_100%_100%,#e0e7ff_0%,transparent_55%)]" />
        <svg className="absolute -left-10 top-10 h-56 w-56 text-brand-600/10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1">
          <path d="M3 21h18M6 21V9l6-6 6 6v12M9 21v-6h6v6M4 9h16" />
        </svg>
        <svg className="absolute right-4 top-24 h-64 w-64 text-brand-600/10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1">
          <path d="M4 21V4h9M4 8h9M4 12h6M20 21V9l-4-5M16 9h8" />
          <path d="M20 21v-6M18 15h4" />
        </svg>
        <svg className="absolute bottom-6 left-10 h-40 w-40 text-brand-600/10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1">
          <rect x="3" y="14" width="8" height="4" rx="1" />
          <rect x="6" y="10" width="8" height="4" rx="1" />
          <rect x="9" y="6" width="8" height="4" rx="1" />
        </svg>
        <svg className="absolute bottom-10 right-16 h-44 w-44 text-brand-600/10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1">
          <path d="M3 16a9 9 0 0 1 18 0z" />
          <path d="M12 7v9M7 16h10" />
        </svg>
        <svg className="absolute left-1/2 top-1/3 h-72 w-72 -translate-x-1/2 text-brand-600/[0.06]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="0.8">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9c.14.36.44.65.8.8H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      </div>

      <div className="relative mx-auto flex min-h-screen max-w-4xl items-center justify-center px-4 py-10">
        <div className="w-full rounded-3xl bg-white/95 p-6 shadow-[0_24px_60px_-24px_rgba(15,23,42,0.28)] backdrop-blur sm:p-10">
          <div className="flex items-center gap-2 text-[19px] font-extrabold tracking-tight text-slate-900">
            <span className="h-2.5 w-2.5 rounded-full bg-brand-600" />
            Avizo <span className="text-brand-600">BY</span>
          </div>

          <div className="mt-6 grid items-center gap-8 md:grid-cols-[190px_1fr]">
            <div className="mx-auto grid h-40 w-40 place-items-center rounded-full bg-gradient-to-br from-blue-50 to-blue-100">
              <svg className="h-20 w-20 animate-[spin_6s_linear_infinite] text-brand-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9c.14.36.44.65.8.8H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
            </div>

            <div className="text-center md:text-left">
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                Идут технические работы
              </h1>
              <p className="mt-3 text-[15px] leading-relaxed text-slate-500">
                Мы обновляем Avizo BY - добавляем новые разделы и чиним то, что просили.
                Объявления, закладки и сообщения никуда не денутся, всё сохранится.
              </p>

              <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-blue-50 px-4 py-2 text-[13px] font-semibold text-brand-700">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3 2" />
                </svg>
                {text?.trim() || DEFAULT_TEXT}
              </div>

              <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-slate-200">
                <div className="h-full w-2/5 animate-[maintenanceRun_2.4s_ease-in-out_infinite] rounded-full bg-gradient-to-r from-brand-600 to-blue-400" />
              </div>

              <button
                type="button"
                onClick={() => window.location.reload()}
                className="mt-5 w-full rounded-xl bg-brand-600 px-6 py-3.5 text-[15px] font-bold text-white transition-colors hover:bg-brand-700 sm:w-auto sm:px-8"
              >
                Проверить снова
              </button>

              <p className="mt-5 border-t border-slate-100 pt-4 text-[13px] text-slate-500">
                Заждались? Напишите нам -{' '}
                <a href="https://t.me/avizo_by" className="font-semibold text-brand-600">
                  @avizo_by
                </a>
              </p>
            </div>
          </div>
        </div>
      </div>

      <style>{'@keyframes maintenanceRun{0%{margin-left:-40%}100%{margin-left:100%}}'}</style>
    </div>
  )
}
