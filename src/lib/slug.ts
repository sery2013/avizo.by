const TRANSLIT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i',
  й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't',
  у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '',
  э: 'e', ю: 'yu', я: 'ya',
}

/** Русский заголовок латиницей: «Продажа 3-комнатной» -> «prodazha-3-komnatnoy». */
export function slugifyTitle(title: string, maxLength = 64): string {
  const words = title
    .toLowerCase()
    .split('')
    .map((char) => TRANSLIT[char] ?? char)
    .join('')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)

  const kept: string[] = []
  let length = 0
  for (const word of words) {
    const next = length ? length + 1 + word.length : word.length
    if (next > maxLength) break
    kept.push(word)
    length = next
  }
  return kept.join('-')
}

/** Адрес объявления: номер обязателен, слова из заголовка нужны только для читаемости. */
export function listingPath(kind: string, id: string, title?: string | null): string {
  const slug = slugifyTitle(title ?? '')
  return slug ? `/listing/${kind}/${id}/${slug}/` : `/listing/${kind}/${id}/`
}
