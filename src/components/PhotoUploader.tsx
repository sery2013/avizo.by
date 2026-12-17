import { useRef, useState } from 'react'
import { ImagePlus, Loader2, X } from 'lucide-react'
import { uploadListingImage } from '../lib/queries'
import { useToast } from '../hooks/useToast'
import { cn } from '../lib/utils'

interface PhotoUploaderProps {
  userId: string
  photos: string[]
  onChange: (photos: string[]) => void
  max?: number
}

export function PhotoUploader({ userId, photos, onChange, max = 6 }: PhotoUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(0)
  const { show } = useToast()

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return
    const free = max - photos.length
    if (free <= 0) {
      show(`Можно загрузить не больше ${max} фото`, 'error')
      return
    }
    const selected = Array.from(files).slice(0, free)
    setUploading(selected.length)
    const uploaded: string[] = []
    for (const file of selected) {
      try {
        const url = await uploadListingImage(file, userId)
        uploaded.push(url)
        onChange([...photos, ...uploaded])
      } catch (error) {
        show(error instanceof Error ? error.message : 'Не удалось загрузить фото', 'error')
      } finally {
        setUploading((value) => Math.max(0, value - 1))
      }
    }
    if (inputRef.current) inputRef.current.value = ''
  }

  const remove = (url: string) => onChange(photos.filter((photo) => photo !== url))

  return (
    <div>
      <div className="grid grid-cols-3 gap-2">
        {photos.map((photo, index) => (
          <div key={photo} className="relative aspect-square overflow-hidden rounded-xl bg-slate-100">
            <img src={photo} alt={`Фото ${index + 1}`} className="h-full w-full object-cover" />
            {index === 0 && (
              <span className="absolute bottom-1 left-1 rounded-md bg-slate-900/70 px-1.5 py-0.5 text-[11.5px] font-semibold text-white">
                Обложка
              </span>
            )}
            <button
              type="button"
              aria-label="Удалить фото"
              onClick={() => remove(photo)}
              className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-slate-900/60 text-white backdrop-blur"
            >
              <X size={13} />
            </button>
          </div>
        ))}

        {Array.from({ length: uploading }).map((_, index) => (
          <div key={`upload-${index}`} className="grid aspect-square place-items-center rounded-xl bg-slate-100">
            <Loader2 size={20} className="animate-spin text-brand-500" />
          </div>
        ))}

        {photos.length + uploading < max && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className={cn(
              'flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 text-slate-400',
              'transition hover:border-brand-300 hover:text-brand-500',
            )}
          >
            <ImagePlus size={22} />
            <span className="text-[12.5px] font-medium">Добавить</span>
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(event) => void handleFiles(event.target.files)}
      />
      <p className="mt-2 text-[13px] text-slate-400">
        До {max} фото. Первое станет обложкой, изображения сжимаются автоматически.
      </p>
    </div>
  )
}
