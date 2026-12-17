export interface StoredDraft<TForm> {
  kind: string
  variant: string | null
  form: TForm
  savedAt: number
}

interface ReadOptions<TForm> {
  allowedKinds: readonly string[]
  empty: TForm
  normalize?: (form: TForm) => TForm
}

/**
 * Разбор черновика из localStorage. Данные приходят из браузера, поэтому проверяем всё:
 * неизвестный раздел, битый JSON или чужие поля не должны попадать в форму.
 */
export function readDraft<TForm>(key: string, options: ReadOptions<TForm>): StoredDraft<TForm> | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const value = JSON.parse(raw) as Partial<StoredDraft<TForm>> | null
    if (!value || typeof value !== 'object') return null
    if (typeof value.kind !== 'string' || !options.allowedKinds.includes(value.kind)) return null
    if (!value.form || typeof value.form !== 'object') return null
    const merged = { ...options.empty, ...(value.form as object) } as TForm
    return {
      kind: value.kind,
      variant: typeof value.variant === 'string' ? value.variant : null,
      form: options.normalize ? options.normalize(merged) : merged,
      savedAt: Number(value.savedAt ?? 0) || 0,
    }
  } catch {
    return null
  }
}

export function writeDraft<TForm>(key: string, draft: StoredDraft<TForm> | null): void {
  try {
    if (draft) localStorage.setItem(key, JSON.stringify(draft))
    else localStorage.removeItem(key)
  } catch {
    // приватный режим: черновик не сохранится, на работу сайта это не влияет
  }
}
