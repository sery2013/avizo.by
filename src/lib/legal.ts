import policy from './privacy-policy.md?raw'
import terms from './terms.md?raw'

/**
 * Готовый текст политики конфиденциальности (src/lib/privacy-policy.md).
 * Админ может заменить его в разделе «Футер и документы» → «Политика конфиденциальности».
 * Разметка простая: «## » - заголовок, «- » - пункт списка, пустая строка - новый абзац.
 */
export const DEFAULT_PRIVACY_POLICY = policy

/** Готовый текст пользовательского соглашения (src/lib/terms.md). */
export const DEFAULT_TERMS = terms
