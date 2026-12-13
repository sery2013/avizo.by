import policy from './privacy-policy.md?raw'

/**
 * Готовый текст политики конфиденциальности (src/lib/privacy-policy.md).
 * Админ может заменить его в разделе «Футер и документы» → «Политика конфиденциальности».
 * Разметка простая: «## » — заголовок, «- » — пункт списка, пустая строка — новый абзац.
 */
export const DEFAULT_PRIVACY_POLICY = policy
