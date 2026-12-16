import { useCallback, useEffect, useMemo, useState } from 'react'
import { MessageSquare, Star } from 'lucide-react'
import type { ItemType, Review } from '../lib/types'
import { fetchReviews, hasConversationWith, replyToReview, submitReview } from '../lib/queries'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import { RatingStars, StarPicker } from './ui/RatingStars'
import { RowSkeleton } from './ui/Skeleton'
import { formatDateShort, initials } from '../lib/utils'

interface ReviewsSectionProps {
  itemType: ItemType
  itemId: string
  ownerId?: string | null
  onAuthRequired: () => void
}

export function ReviewsSection({ itemType, itemId, ownerId, onAuthRequired }: ReviewsSectionProps) {
  const { user, profile } = useAuth()
  const { show } = useToast()
  const [reviews, setReviews] = useState<Review[]>([])
  const [loading, setLoading] = useState(true)
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [replyFor, setReplyFor] = useState<string | null>(null)
  const [replyDraft, setReplyDraft] = useState('')
  const [replyBusy, setReplyBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await fetchReviews(itemType, itemId)
      setReviews(data)
      const own = data.find((review) => review.user_id === user?.id)
      if (own) {
        setRating(own.rating)
        setComment(own.comment ?? '')
      }
      setError(null)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Не удалось загрузить отзывы')
    } finally {
      setLoading(false)
    }
  }, [itemId, itemType, user?.id])

  useEffect(() => {
    void load()
  }, [load])

  const average = useMemo(() => {
    if (!reviews.length) return 0
    return Math.round((reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length) * 10) / 10
  }, [reviews])

  const ownReview = reviews.find((review) => review.user_id === user?.id)
  const isOwner = Boolean(user && ownerId && user.id === ownerId)
  const [chatChecked, setChatChecked] = useState(false)
  const [canReview, setCanReview] = useState(false)

  useEffect(() => {
    if (!user || !ownerId || isOwner) {
      setChatChecked(true)
      setCanReview(false)
      return
    }
    let alive = true
    setChatChecked(false)
    hasConversationWith(ownerId)
      .then((ok) => {
        if (!alive) return
        setCanReview(ok)
        setChatChecked(true)
      })
      .catch(() => {
        if (!alive) return
        setCanReview(false)
        setChatChecked(true)
      })
    return () => {
      alive = false
    }
  }, [user, ownerId, isOwner])

  const saveReply = async (review: Review) => {
    setReplyBusy(true)
    try {
      await replyToReview(review.id, replyDraft)
      setReplyFor(null)
      setReplyDraft('')
      show(replyDraft.trim() ? 'Ответ опубликован' : 'Ответ удалён', 'success')
      await load()
    } catch (replyError) {
      show(replyError instanceof Error ? replyError.message : 'Не удалось сохранить ответ', 'error')
    } finally {
      setReplyBusy(false)
    }
  }
  const visible = expanded ? reviews : reviews.slice(0, 3)

  const handleSubmit = async () => {
    if (!user) {
      onAuthRequired()
      return
    }
    if (!rating) {
      show('Поставьте оценку от 1 до 5 звёзд', 'error')
      return
    }
    setSubmitting(true)
    try {
      await submitReview({
        itemType,
        itemId,
        rating,
        comment,
        userId: user.id,
        authorName: profile?.full_name || user.email?.split('@')[0] || 'Пользователь',
      })
      show(ownReview ? 'Отзыв обновлён' : 'Спасибо за отзыв!', 'success')
      await load()
    } catch (submitError) {
      show(submitError instanceof Error ? submitError.message : 'Не удалось сохранить отзыв', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="mt-6 border-t border-slate-100 pt-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-bold text-slate-900">Отзывы и оценки</h2>
        {reviews.length > 0 && (
          <span className="flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-[12.5px] font-bold text-amber-600">
            <Star size={13} fill="currentColor" strokeWidth={0} />
            {average.toFixed(1)}
            <span className="font-medium text-amber-500/80">· {reviews.length}</span>
          </span>
        )}
      </div>

      <div className="mt-3 rounded-2xl bg-slate-50 p-4">
        {user ? (
          isOwner ? (
            <p className="text-[13px] leading-relaxed text-slate-500">
              Это ваше объявление, поэтому оценивать его нельзя. Отзывы других людей можно читать и отвечать на них.
            </p>
          ) : !chatChecked ? null : !canReview && !ownReview ? (
            <p className="text-[13px] leading-relaxed text-slate-500">
              Отзыв можно оставить после переписки с продавцом. Нажмите «Написать» в карточке объявления и задайте
              вопрос - форма откроется после ответа.
            </p>
          ) : (
          <>
            <p className="text-[13px] font-semibold text-slate-700">
              {ownReview ? 'Ваша оценка' : 'Оцените, если пользовались услугой'}
            </p>
            <div className="mt-2">
              <StarPicker value={rating} onChange={setRating} size={28} />
            </div>
            <textarea
              value={comment}
              onChange={(event) => setComment(event.target.value.slice(0, 600))}
              rows={3}
              placeholder="Короткий отзыв: что понравилось, что нет"
              className="field mt-3 resize-none text-[13.5px]"
            />
            <div className="mt-2.5 flex items-center justify-between">
              <span className="text-[11px] text-slate-400">{comment.length}/600</span>
              <button
                type="button"
                onClick={() => void handleSubmit()}
                disabled={submitting}
                className="btn-primary px-4 py-2 text-[13px]"
              >
                {submitting ? 'Сохраняем…' : ownReview ? 'Обновить отзыв' : 'Отправить отзыв'}
              </button>
            </div>
          </>
          )
        ) : (
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-amber-500 shadow-sm">
              <Star size={18} fill="currentColor" strokeWidth={0} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-slate-700">Хотите оставить отзыв?</p>
              <p className="text-[12px] text-slate-500">Войдите, чтобы поставить оценку</p>
            </div>
            <button type="button" onClick={onAuthRequired} className="btn-soft shrink-0 px-3 py-2 text-[12.5px]">
              Войти
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="mt-3">
          <RowSkeleton count={2} />
        </div>
      ) : error ? (
        <p className="mt-3 text-[13px] text-rose-500">{error}</p>
      ) : reviews.length ? (
        <div className="mt-4 space-y-3">
          {visible.map((review) => (
            <article key={review.id} className="rounded-xl border border-slate-100 bg-white p-3.5">
              <div className="flex items-start gap-2.5">
                <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-50 text-[11px] font-bold text-brand-700">
                  {initials(review.author_name)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-[12.5px] font-semibold text-slate-800">
                      {review.author_name || 'Пользователь'}
                      {review.user_id === user?.id && <span className="ml-1 text-brand-600">(вы)</span>}
                    </p>
                    <span className="shrink-0 text-[11px] text-slate-400">{formatDateShort(review.created_at)}</span>
                  </div>
                  <RatingStars value={review.rating} size={12} className="mt-1" />
                  {review.comment && (
                    <p className="mt-1.5 whitespace-pre-line text-[13px] leading-relaxed text-slate-600">
                      {review.comment}
                    </p>
                  )}

                  {review.reply && (
                    <div className="mt-2 rounded-xl border-l-2 border-brand-300 bg-brand-50/60 px-3 py-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-700">
                        Ответ автора{review.replied_at ? ` · ${formatDateShort(review.replied_at)}` : ''}
                      </p>
                      <p className="mt-1 whitespace-pre-line text-[12.5px] leading-relaxed text-slate-600">
                        {review.reply}
                      </p>
                    </div>
                  )}

                  {isOwner && review.user_id !== user?.id && (
                    replyFor === review.id ? (
                      <div className="mt-2">
                        <textarea
                          value={replyDraft}
                          onChange={(event) => setReplyDraft(event.target.value.slice(0, 1000))}
                          rows={3}
                          placeholder="Ответьте на отзыв: уточните детали, предложите решение"
                          className="field resize-none text-[13px]"
                        />
                        <div className="mt-1.5 flex items-center justify-between">
                          <span className="text-[11px] text-slate-400">{replyDraft.length}/1000</span>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setReplyFor(null)
                                setReplyDraft('')
                              }}
                              className="rounded-lg bg-white px-3 py-1.5 text-[12px] font-semibold text-slate-500 ring-1 ring-slate-200"
                            >
                              Отмена
                            </button>
                            <button
                              type="button"
                              onClick={() => void saveReply(review)}
                              disabled={replyBusy}
                              className="btn-primary px-3 py-1.5 text-[12px]"
                            >
                              {replyBusy ? 'Сохраняем…' : 'Опубликовать'}
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setReplyFor(review.id)
                          setReplyDraft(review.reply ?? '')
                        }}
                        className="mt-2 flex items-center gap-1.5 text-[12px] font-semibold text-brand-700"
                      >
                        <MessageSquare size={13} />
                        {review.reply ? 'Изменить ответ' : 'Ответить на отзыв'}
                      </button>
                    )
                  )}
                </div>
              </div>
            </article>
          ))}
          {reviews.length > 3 && (
            <button
              type="button"
              onClick={() => setExpanded((value) => !value)}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2.5 text-[12.5px] font-semibold text-slate-600"
            >
              <MessageSquare size={14} />
              {expanded ? 'Свернуть отзывы' : `Показать все ${reviews.length} отзывов`}
            </button>
          )}
        </div>
      ) : (
        <p className="mt-3 rounded-xl border border-dashed border-slate-200 px-3.5 py-4 text-center text-[12.5px] text-slate-400">
          Отзывов пока нет - станьте первым
        </p>
      )}
    </section>
  )
}
