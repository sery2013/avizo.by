// Не даёт закоммитить ключ подписи, keystore или пароль в публичный репозиторий.
// Проверяются только отслеживаемые файлы: локальные gitignored копии не мешают сборке.
import { execFileSync } from 'node:child_process'

const SECRET_FILES = /(^|\/)ANDROID_SIGNING_INFO.*\.txt$|\.(jks|keystore)$|(^|\/)keystore\.properties$/i
const SECRET_TEXT =
  /storePassword\s*[=:]\s*\S|keyPassword\s*[=:]\s*\S|BEGIN [A-Z ]*PRIVATE KEY|SERVICE_ROLE_KEY\s*[=:]\s*eyJ/
const SKIP = [/\.md$/, /package-lock\.json$/, /^scripts\/check-secrets\.mjs$/]

// git grep отдаёт код 1, когда совпадений нет: это не ошибка.
const git = (args) => {
  try {
    return execFileSync('git', args, { encoding: 'utf8' })
  } catch (error) {
    if (error.status === 1) return ''
    throw error
  }
}
const tracked = git(['ls-files']).split('\n').filter(Boolean)

const problems = []
for (const file of tracked) {
  if (SECRET_FILES.test(file)) problems.push(`${file}: файл с ключом подписи в репозитории`)
}
const candidates = tracked.filter((file) => !SKIP.some((pattern) => pattern.test(file)))
if (candidates.length > 0) {
  const hits = git(['grep', '-nIiE', SECRET_TEXT.source, '--', ...candidates])
    .split('\n')
    .filter(Boolean)
  problems.push(...hits)
}

if (problems.length > 0) {
  console.error('Секреты в репозитории:\n' + problems.map((line) => `  ${line}`).join('\n'))
  process.exit(1)
}
