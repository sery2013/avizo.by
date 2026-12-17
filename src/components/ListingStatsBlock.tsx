import { useEffect, useState } from 'react'
import { ArrowUp, CalendarPlus, Eye, Heart, Loader2, MessageSquare, Phone } from 'lucide-react'
import {
  bumpListing,
  fetchListingStats,
  errorMessage,
  renewListing,
  type ListingKind,
  type ListingStats,
} from '../lib/queries'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import { plural } from '../lib/utils'

const DAY = 24 * 60 * 60 * 1000

export function ListingStatsBlock({
  kind,
  id,
  active,
  onBumped,
}: {
  kind: ListingKind
  id: string
  active: boolean
  onBumped?: () => void
}) {
  const { show } = useToast()
  const { isAdmin } = useAuth()
  const [stats, setStats] = useState<ListingStats | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    fetchListingStats(kind, id)
      .then((value) => {
        if (alive) setStats(value)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [kind, id])

  if (!stats) return null

  const daysLeft = stats.expires_at
    ? Math.max(0, Math.ceil((new Date(stats.expires_at).getTime() - Date.now()) / DAY))
    : null
  const canBump = !stats.bumped_at || Date.now() - new Date(stats.bumped_at).getTime() > DAY / 2
  const canRenew = daysLeft !== null && daysLeft <= 20

  const refresh = async (message: string) => {
    const next = await fetchListingStats(kind, id)
    setStats(next)
    show(message, 'success')
    onBumped?.()
  }

  const bump = async () => {
    setBusy(true)
    try {
      await bumpListing(kind, id)
      await refresh('Объявление поднято в ленте')
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  const renew = async () => {
    setBusy(true)
    try {
      await renewListing(kind, id)
      await refresh('Публикация продлена на 30 дней')
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-slate-50 px-3 py-2">
      <Metric icon={<Eye size={12} />} value={stats.views} label="просмотров" />
      <Metric icon={<Phone size={12} />} value={stats.calls} label="звонков" />
      <Metric icon={<Heart size={12} />} value={stats.saved} label="в избранном" />
      <Metric icon={<MessageSquare size={12} />} value={stats.messages} label="сообщений" />
      {active && daysLeft !== null && (
        <span className="ml-auto flex items-center gap-2 text-[13.5px] text-slate-500">
          {daysLeft === 0 ? 'срок истёк' : `${daysLeft} ${plural(daysLeft, 'день', 'дня', 'дней')}`}
          {isAdmin ? (
            <button
              type="button"
              onClick={() => void bump()}
              disabled={busy || !canBump}
              title={canBump ? 'Поднять в ленте' : 'Поднимать можно раз в 12 часов'}
              className="flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[13.5px] font-semibold text-brand-700 ring-1 ring-brand-100 disabled:opacity-50"
            >
              {busy ? <Loader2 size={11} className="animate-spin" /> : <ArrowUp size={11} />}
              Поднять
            </button>
          ) : canRenew ? (
            <button
              type="button"
              onClick={() => void renew()}
              disabled={busy}
              title="Продлить публикацию на 30 дней"
              className="flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[13.5px] font-semibold text-brand-700 ring-1 ring-brand-100 disabled:opacity-50"
            >
              {busy ? <Loader2 size={11} className="animate-spin" /> : <CalendarPlus size={11} />}
              Продлить на 30 дней
            </button>
          ) : null}
        </span>
      )}
    </div>
  )
}

function Metric({ icon, value, label }: { icon: React.ReactNode; value: number; label: string }) {
  return (
    <span className="flex items-center gap-1 text-[13.5px] text-slate-600" title={label}>
      <span className="text-slate-400">{icon}</span>
      <b className="font-semibold text-slate-800">{value}</b>
    </span>
  )
}
