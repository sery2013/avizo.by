import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  actionUrl,
  brevoErrorMessage,
  hashCode,
  isDisposableEmail,
  isValidEmail,
  normalizeEmail,
  randomCode,
  randomToken,
  resetMail,
  sha256Hex,
  signupMail,
  TOKEN_MINUTES,
} from './lib.ts'

test('почта проверяется строго, но обычные адреса проходят', () => {
  assert.equal(isValidEmail('user@avizo.by'), true)
  assert.equal(isValidEmail('  User.Name+tag@mail.ru '), true)
  assert.equal(isValidEmail('user@'), false)
  assert.equal(isValidEmail('user@localhost'), false)
  assert.equal(isValidEmail('user@@mail.ru'), false)
  assert.equal(isValidEmail('user@mail..ru'), false)
  assert.equal(isValidEmail('нет-собаки'), false)
  assert.equal(isValidEmail('user@mail.r'), false)
  assert.equal(isValidEmail(42), false)
  assert.equal(normalizeEmail(' A@B.BY '), 'a@b.by')
})

test('одноразовые домены отклоняются вместе с поддоменами', () => {
  assert.equal(isDisposableEmail('a@mailinator.com'), true)
  assert.equal(isDisposableEmail('a@inbox.mailinator.com'), true)
  assert.equal(isDisposableEmail('a@yopmail.com'), true)
  assert.equal(isDisposableEmail('a@gmail.com'), false)
  assert.equal(isDisposableEmail('a@notmailinator.com'), false)
})

test('токен длинный и разный, код шестизначный', () => {
  const first = randomToken()
  const second = randomToken()
  assert.equal(first.length, 64)
  assert.match(first, /^[0-9a-f]{64}$/)
  assert.notEqual(first, second)
  for (let i = 0; i < 20; i += 1) assert.match(randomCode(), /^\d{6}$/)
})

test('хеши стабильны, код привязан к адресу', async () => {
  assert.equal(await sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  assert.equal(await hashCode('A@B.by', '123456'), await hashCode('a@b.by', '123456'))
  assert.notEqual(await hashCode('a@b.by', '123456'), await hashCode('c@b.by', '123456'))
})

test('ссылка ведёт на нужный параметр и не теряет домен', () => {
  assert.equal(
    actionUrl('https://avizo.by/', 'signup', 'tok'),
    'https://avizo.by/?confirm=tok',
  )
  assert.equal(actionUrl('https://avizo.by', 'reset', 'tok'), 'https://avizo.by/?reset=tok')
  assert.equal(actionUrl('http://localhost:12000/', 'reset', 'a b'), 'http://localhost:12000/?reset=a%20b')
})

test('письмо о регистрации содержит код, ссылку и срок жизни', () => {
  const mail = signupMail({ senderName: 'Avizo BY', siteUrl: 'https://avizo.by', token: 'tok', code: '123456' })
  assert.match(mail.subject, /123456/)
  assert.match(mail.html, /123456/)
  assert.match(mail.html, /https:\/\/avizo\.by\/\?confirm=tok/)
  assert.match(mail.html, new RegExp(`${TOKEN_MINUTES} минут`))
  assert.match(mail.text, /https:\/\/avizo\.by\/\?confirm=tok/)
  assert.match(mail.text, /123456/)
  assert.match(mail.text, new RegExp(`${TOKEN_MINUTES} минут`))
  assert.doesNotMatch(mail.html, /<script/i)
})

test('письмо о сбросе пароля ведёт на сброс и успокаивает при чужом запросе', () => {
  const mail = resetMail({ senderName: 'Avizo BY', siteUrl: 'https://avizo.by', token: 'tok', code: '654321' })
  assert.match(mail.subject, /654321/)
  assert.match(mail.html, /https:\/\/avizo\.by\/\?reset=tok/)
  assert.match(mail.text, /пароль останется прежним/)
  assert.doesNotMatch(mail.text, /бесплатно|выигрыш|срочно|!!!|100%/i)
})

test('имена подставляются в письмо без HTML-инъекции', () => {
  const mail = signupMail({ senderName: '<b>Злой</b>', siteUrl: 'https://avizo.by', token: 'tok', code: '111111' })
  assert.doesNotMatch(mail.html, /<b>Злой<\/b>/)
  assert.match(mail.html, /&lt;b&gt;Злой&lt;\/b&gt;/)
})

test('ошибки Brevo переводятся в короткие коды', () => {
  assert.equal(brevoErrorMessage(429, ''), 'brevo_rate')
  assert.equal(brevoErrorMessage(401, ''), 'brevo_auth')
  assert.equal(brevoErrorMessage(500, ''), 'brevo_down')
  assert.equal(brevoErrorMessage(400, '{"message":"invalid sender"}'), 'brevo_sender')
  assert.equal(brevoErrorMessage(400, '{"message":"bad"}'), 'brevo_rejected')
})
