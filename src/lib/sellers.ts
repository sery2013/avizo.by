import { useEffect, useState } from 'react'
import { fetchPublicSeller } from './phoneVerification'

export interface SellersIndex {
  byId: Record<string, string>
  bySlug: Record<string, string>
}

const EMPTY_INDEX: SellersIndex = { byId: {}, bySlug: {} }
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

let indexRequest: Promise<SellersIndex> | null = null

/** Соответствие id ↔ читаемая часть ссылки собирается скриптом при сборке (public/sellers.json). */
export function loadSellersIndex(): Promise<SellersIndex> {
  indexRequest ??= fetch(`${import.meta.env.BASE_URL}sellers.json`)
    .then((response) => (response.ok ? response.json() : EMPTY_INDEX))
    .then((data: Partial<SellersIndex> | null) => ({
      byId: data?.byId ?? {},
      bySlug: data?.bySlug ?? {},
    }))
    .catch(() => EMPTY_INDEX)
  return indexRequest
}

export async function resolveSeller(param: string): Promise<{ id: string; slug: string } | null> {
  const index = await loadSellersIndex()
  const known = index.bySlug[param]
  if (known) return { id: known, slug: param }
  if (UUID_RE.test(param)) return { id: param, slug: index.byId[param] ?? '' }
  return null
}

const names = new Map<string, string>()
const pending = new Map<string, Promise<string>>()

function loadName(id: string): Promise<string> {
  const known = names.get(id)
  if (known) return Promise.resolve(known)
  const running = pending.get(id)
  if (running) return running
  const request = fetchPublicSeller(id)
    .then((seller) => {
      const name = seller?.name?.trim() ?? ''
      if (name) names.set(id, name)
      return name
    })
    .catch(() => '')
    .finally(() => pending.delete(id))
  pending.set(id, request)
  return request
}

/** Имя продавца грузится лениво: один запрос на продавца, повторы берутся из кеша. */
export function useSellerName(id: string | null | undefined): string {
  const [name, setName] = useState(() => (id ? (names.get(id) ?? '') : ''))

  useEffect(() => {
    if (!id) {
      setName('')
      return
    }
    const known = names.get(id)
    if (known) {
      setName(known)
      return
    }
    let active = true
    void loadName(id).then((value) => {
      if (active && value) setName(value)
    })
    return () => {
      active = false
    }
  }, [id])

  return name
}

/** Читаемая часть ссылки на профиль; пустая строка, если продавца ещё нет в индексе. */
export function useSellerSlug(id: string | null | undefined): string {
  const [slug, setSlug] = useState('')

  useEffect(() => {
    if (!id) {
      setSlug('')
      return
    }
    let active = true
    void loadSellersIndex().then((index) => {
      if (active) setSlug(index.byId[id] ?? '')
    })
    return () => {
      active = false
    }
  }, [id])

  return slug
}
