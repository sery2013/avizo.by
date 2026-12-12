import { useState } from 'react'
import { Check, Copy, Database, Github, KeyRound, MapPin, Terminal } from 'lucide-react'

const ENV_EXAMPLE = `# .env.local
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon public key>
NEXT_PUBLIC_ADMIN_EMAIL=admin@example.com
# для GitHub Pages project site:
VITE_BASE=/<repo>/`

function CopyBlock({ code }: { code: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="relative mt-2 overflow-hidden rounded-xl bg-slate-900">
      <pre className="no-scrollbar overflow-x-auto p-3.5 pr-12 text-[11px] leading-relaxed text-slate-200">
        <code>{code}</code>
      </pre>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(code)
            setCopied(true)
            window.setTimeout(() => setCopied(false), 1500)
          } catch {
            /* clipboard может быть недоступен */
          }
        }}
        aria-label="Скопировать"
        className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-lg bg-white/10 text-white/80 backdrop-blur transition hover:bg-white/20"
      >
        {copied ? <Check size={14} /> : <Copy size={14} />}
      </button>
    </div>
  )
}

export function SetupNotice() {
  return (
    <div className="mx-auto min-h-screen w-full max-w-[480px] border-x border-slate-200/70 bg-slate-50 shadow-xl">
      <div className="px-5 pb-16 pt-6">
        <div className="flex items-center gap-2.5">
          <div className="relative grid h-11 w-11 place-items-center rounded-[14px] bg-gradient-to-br from-brand-600 to-brand-500 text-white shadow-sm">
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M3 17.5 8.5 10l4 4.5L16 10l5 7.5" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="12" cy="5.5" r="2.2" fill="currentColor" stroke="none" />
            </svg>
            <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-slate-50" />
          </div>
          <div>
            <p className="text-[17px] font-extrabold leading-none tracking-tight text-slate-900">
              CityPulse <span className="text-brand-600">BY</span>
            </p>
            <p className="mt-1 text-[10.5px] font-medium uppercase tracking-[0.14em] text-slate-400">городской сервис</p>
          </div>
        </div>

        <h1 className="mt-7 text-[24px] font-extrabold leading-tight tracking-tight text-slate-900">
          Осталось подключить Supabase
        </h1>
        <p className="mt-2 text-[13.5px] leading-relaxed text-slate-500">
          Приложение полностью статическое и работает напрямую с вашей базой. Пока не заданы ключи, лента
          намеренно пустая — демо-данных нет.
        </p>

        <div className="mt-6 space-y-3">
          <Step
            icon={<Database size={17} />}
            title="1. Примените SQL-миграцию"
            text="Откройте Supabase → SQL Editor и выполните файл supabase_schema.sql из репозитория. Он создаст таблицы, RLS-политики, бакет listings и функции."
          >
            <CopyBlock code="supabase_schema.sql" />
          </Step>

          <Step
            icon={<KeyRound size={17} />}
            title="2. Добавьте ключи"
            text="Создайте .env.local в корне проекта (или задайте переменные в GitHub Actions). Anon key публичный — это нормально, доступ ограничивают RLS-политики."
          >
            <CopyBlock code={ENV_EXAMPLE} />
          </Step>

          <Step
            icon={<MapPin size={17} />}
            title="3. Настройте редиректы входа"
            text="Supabase → Authentication → URL Configuration. Site URL и Redirect URLs должны совпадать с адресом приложения, включая подпапку репозитория."
          >
            <CopyBlock code="https://<username>.github.io/<repo>/" />
          </Step>

          <Step
            icon={<Github size={17} />}
            title="4. Соберите для GitHub Pages"
            text="Соберите проект с базовым путём репозитория и опубликуйте папку dist. Скрипт сборки сам создаст 404.html для прямых ссылок."
          >
            <CopyBlock code={'VITE_BASE=/<repo>/ npm run build'} />
          </Step>
        </div>

        <div className="mt-6 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
          <p className="flex items-center gap-1.5 text-[12.5px] font-bold text-slate-800">
            <Terminal size={14} className="text-brand-600" />
            Администратор
          </p>
          <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
            После первой регистрации выдайте себе флаг администратора:
          </p>
          <CopyBlock code="update public.profiles set is_admin = true where email = 'you@example.com';" />
          <p className="mt-2 text-[11.5px] leading-relaxed text-slate-400">
            Тот же email укажите в NEXT_PUBLIC_ADMIN_EMAIL — кнопка админки появится в профиле. Реальный доступ
            всё равно проверяется RLS на сервере.
          </p>
        </div>

        <p className="mt-6 text-center text-[11px] text-slate-400">
          Подробная инструкция — в README.md репозитория
        </p>
      </div>
    </div>
  )
}

function Step({
  icon,
  title,
  text,
  children,
}: {
  icon: React.ReactNode
  title: string
  text: string
  children?: React.ReactNode
}) {
  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
      <div className="flex items-center gap-2">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600">{icon}</span>
        <h2 className="text-[13.5px] font-bold text-slate-900">{title}</h2>
      </div>
      <p className="mt-2 text-[12px] leading-relaxed text-slate-500">{text}</p>
      {children}
    </section>
  )
}
