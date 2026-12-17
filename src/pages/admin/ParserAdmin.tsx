import { RefreshCw } from 'lucide-react'


export function ParserAdmin() {
  return (
    <div className="space-y-3">
      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
        <h2 className="text-[17px] font-bold text-slate-900">Автопарсер объявлений</h2>
        <p className="mt-1.5 text-[14.5px] leading-relaxed text-slate-500">
          GitHub собирает новые объявления с площадок несколько раз в час. Если объявлений давно не прибавлялось -
          запустите сбор вручную: откроется страница парсера, нажмите там «Run workflow», затем ещё раз «Run workflow».
        </p>
        <a
          href={PARSER_URL}
          target="_blank"
          rel="noreferrer"
          className="btn-primary mt-3 inline-flex items-center gap-2 px-4"
        >
          <RefreshCw size={15} />
          Открыть парсер на GitHub
        </a>
        <p className="mt-2 text-[13.5px] text-slate-400">Сбор идёт порциями по 8-12 минут, новые объявления появляются сразу после каждой порции.</p>
      </div>

      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
        <h3 className="text-[15.5px] font-semibold text-slate-900">Откуда берём объявления</h3>
        <p className="mt-1 text-[14.5px] leading-relaxed text-slate-500">
          Onliner, Realt, GoHome, Kufar, VK, Telegram-каналы и Anika.by. Объявления риелторов, агентств и «сниму
          квартиру» отбрасываются автоматически.
        </p>
        <h3 className="mt-3 text-[15.5px] font-semibold text-slate-900">Эти площадки закрыты для сбора</h3>
        <p className="mt-1 text-[14.5px] leading-relaxed text-slate-500">
          minsk.oirr.by и ceny.by отвечают запретом доступа, edc.sale требует ввода капчи, у tolkai.by телефоны
          открываются только через раздел, закрытый в robots.txt. Их можно добавлять вручную.
        </p>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Ads
// ---------------------------------------------------------------------------

export const PARSER_URL = 'https://github.com/sery2013/avizo.by/actions/workflows/parser.yml'
