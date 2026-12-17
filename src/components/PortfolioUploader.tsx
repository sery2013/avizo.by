import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Loader2, Trash2 } from 'lucide-react'
import type { MasterWork } from '../lib/types'
import { addMasterWork, deleteMasterWork, errorMessage, fetchMasterWorks, uploadWorkPhoto } from '../lib/queries'
import { useToast } from '../hooks/useToast'

interface PortfolioUploaderProps {
  serviceId: string
  userId: string
}

export function PortfolioUploader({ serviceId, userId }: PortfolioUploaderProps) {
  const { show } = useToast()
  const inputRef = useRef<HTMLInputElement>(null)
  const [works, setWorks] = useState<MasterWork[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    fetchMasterWorks(serviceId)
      .then((data) => {
        if (active) setWorks(data)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [serviceId])

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return
    setBusy(true)
    try {
      for (const file of Array.from(files).slice(0, 6)) {
        const url = await uploadWorkPhoto(file, userId)
        const work = await addMasterWork({ serviceId, ownerId: userId, imageUrl: url })
        setWorks((prev) => [...prev, work])
      }
      show('Примеры работ добавлены', 'success')
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const remove = async (id: string) => {
    setBusy(true)
    try {
      await deleteMasterWork(id)
      setWorks((prev) => prev.filter((work) => work.id !== id))
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <p className="mb-2 text-[14.5px] leading-relaxed text-slate-500">
        Фотографии ваших работ: до и после ремонта, установленная сантехника, готовые объекты. До 24 фото.
      </p>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {works.map((work) => (
          <div key={work.id} className="relative overflow-hidden rounded-xl bg-slate-100">
            <img src={work.image_url} alt="Пример работы" className="h-24 w-full object-cover" />
            <button
              type="button"
              onClick={() => void remove(work.id)}
              aria-label="Удалить фото"
              className="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-slate-900/60 text-white backdrop-blur"
            >
              <Trash2 size={13} />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy || works.length >= 24}
          className="grid h-24 place-items-center rounded-xl border-2 border-dashed border-slate-200 text-slate-400 transition hover:border-brand-300 hover:text-brand-500 disabled:opacity-50"
        >
          {busy ? <Loader2 size={18} className="animate-spin" /> : <ImagePlus size={18} />}
        </button>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(event) => void handleFiles(event.target.files)}
      />
    </div>
  )
}
