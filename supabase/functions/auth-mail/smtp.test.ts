// Проверка сборки письма для SMTP: заголовки, кодировка и точки в начале строк.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildMime, dotStuff, encodeHeader, isSmtpReady } from './smtp.ts'

const message = {
  from: { email: 'noreply@avizo.by', name: 'Avizo BY' },
  to: 'user@example.com',
  replyTo: 'help@avizo.by',
  subject: 'Новый пароль Avizo BY: 123456',
  text: 'Здравствуйте! Код: 123456',
  html: '<p>Здравствуйте! Код: 123456</p>',
}

test('письмо для SMTP содержит нужные заголовки', () => {
  const mime = buildMime(message)
  assert.match(mime, /^From: /)
  assert.match(mime, /To: <user@example\.com>/)
  assert.match(mime, /Reply-To: <help@avizo\.by>/)
  assert.match(mime, /Message-ID: <[^>]+@avizo\.by>/)
  assert.match(mime, /Content-Type: multipart\/alternative; boundary="/)
  assert.match(mime, /List-Unsubscribe: <mailto:help@avizo\.by/)
})

test('кириллица в теме кодируется, а не уходит как есть', () => {
  const mime = buildMime(message)
  const subject = mime.split('\r\n').find((line) => line.startsWith('Subject:')) ?? ''
  assert.match(subject, /=\?UTF-8\?B\?/)
  assert.ok(!subject.includes('Новый'), 'в теме не должно быть сырой кириллицы')
})

test('текст и html лежат в отдельных base64-частях', () => {
  const mime = buildMime(message)
  const parts = mime.split('Content-Transfer-Encoding: base64')
  assert.equal(parts.length, 3, 'две части с base64')
  const decoded = parts.slice(1).map((part) => {
    const body = part.split('\r\n\r\n')[1]?.split('--=')[0]?.replace(/\r\n/g, '') ?? ''
    return Buffer.from(body, 'base64').toString('utf8')
  })
  assert.match(decoded[0], /Код: 123456/)
  assert.match(decoded[1], /<p>Здравствуйте/)
})

test('точка в начале строки удваивается', () => {
  assert.equal(dotStuff('.hidden\r\nтекст\r\n.ещё'), '..hidden\r\nтекст\r\n..ещё')
})

test('латинский заголовок не кодируется зря', () => {
  assert.equal(encodeHeader('Avizo BY'), 'Avizo BY')
})

test('SMTP считается настроенным только целиком', () => {
  assert.equal(isSmtpReady(null), false)
  assert.equal(isSmtpReady({ host: 'smtp-relay.brevo.com', port: 587, login: '', password: '' }), false)
  assert.equal(isSmtpReady({ host: 'smtp-relay.brevo.com', port: 587, login: 'a@b.by', password: 'x' }), true)
})

test('кириллическое имя отправителя кодируется без кавычек внутри', () => {
  const mime = buildMime({ ...message, from: { email: 'noreply@avizo.by', name: 'Авизо Бай' } })
  const from = mime.split('\r\n').find((line) => line.startsWith('From:')) ?? ''
  const encoded = from.match(/=\?UTF-8\?B\?([^?]+)\?=/)?.[1] ?? ''
  assert.equal(Buffer.from(encoded, 'base64').toString('utf8'), 'Авизо Бай')
  assert.match(from, /<noreply@avizo\.by>/)
})

test('латинское имя отправителя остаётся в кавычках', () => {
  const mime = buildMime(message)
  assert.match(mime, /^From: "Avizo BY" <noreply@avizo\.by>/)
})
