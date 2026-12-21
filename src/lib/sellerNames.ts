import { useEffect, useState } from 'react'
import { fetchPublicSeller } from './phoneVerification'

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
