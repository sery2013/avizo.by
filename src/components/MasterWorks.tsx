import { useEffect, useState } from 'react'
import { ImageOff } from 'lucide-react'
import type { MasterWork } from '../lib/types'
import { fetchMasterWorks } from '../lib/queries'

export function MasterWorks({ serviceId }: { serviceId: string }) {
  const [works, setWorks] = useState<MasterWork[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    setLoading(true)
    fetchMasterWorks(serviceId)
      .then((data) => {
        if (active) setWorks(data)
      })
      .catch(() => {
        if (active) setWorks([])
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [serviceId])

  if (loading || works.length === 0) return null

  return (
    <section className="mt-5">
      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-bold text-slate-900">Примеры работ</h2>
        <span className="text-[12px] text-slate-400">{works.length}</span>
      </div>
      <div className="no-scrollbar -mx-5 mt-2.5 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0">
        {works.map((work) => (
          <figure
            key={work.id}
            className="w-[150px] shrink-0 overflow-hidden rounded-xl bg-slate-100 sm:w-auto"
          >
            <img
              src={work.image_url}
              alt={work.caption || 'Пример работы'}
              loading="lazy"
              className="h-[110px] w-full object-cover sm:h-[130px]"
            />
            {work.caption && (
              <figcaption className="line-clamp-2 px-2 py-1.5 text-[11.5px] leading-snug text-slate-500">
                {work.caption}
              </figcaption>
            )}
          </figure>
        ))}
      </div>
    </section>
  )
}

export function MasterWorksEmptyHint() {
  return (
    <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-[12.5px] text-slate-500">
      <ImageOff size={15} />
      Мастер ещё не добавил примеры работ
    </div>
  )
}
