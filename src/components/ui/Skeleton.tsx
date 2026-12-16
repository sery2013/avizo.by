import { cn } from '../../lib/utils'

export function SkeletonBlock({ className }: { className?: string }) {
  return <div className={cn('skeleton', className)} />
}

export function ListingCardSkeleton() {
  return (
    <div className="card overflow-hidden">
      <SkeletonBlock className="aspect-[4/3] w-full rounded-none" />
      <div className="space-y-2.5 p-3.5">
        <div className="flex gap-2">
          <SkeletonBlock className="h-5 w-20 rounded-full" />
          <SkeletonBlock className="h-5 w-16 rounded-full" />
          <SkeletonBlock className="h-5 w-14 rounded-full" />
        </div>
        <SkeletonBlock className="h-4 w-11/12" />
        <SkeletonBlock className="h-4 w-2/3" />
        <div className="flex items-center justify-between pt-1">
          <SkeletonBlock className="h-3 w-24" />
          <SkeletonBlock className="h-3 w-16" />
        </div>
      </div>
    </div>
  )
}

export function FeedSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-3.5">
      {Array.from({ length: count }).map((_, index) => (
        <ListingCardSkeleton key={index} />
      ))}
    </div>
  )
}

export function StoriesSkeleton() {
  return (
    <div className="flex gap-3 overflow-hidden px-4 py-1">
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="flex w-[68px] shrink-0 flex-col items-center gap-1.5">
          <SkeletonBlock className="h-[62px] w-[62px] rounded-full" />
          <SkeletonBlock className="h-2.5 w-12 rounded-full" />
        </div>
      ))}
    </div>
  )
}

export function RowSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="card flex gap-3 p-3">
          <SkeletonBlock className="h-16 w-16 shrink-0 rounded-xl" />
          <div className="flex-1 space-y-2">
            <SkeletonBlock className="h-4 w-3/4" />
            <SkeletonBlock className="h-3 w-1/2" />
            <SkeletonBlock className="h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function StatsSkeleton() {
  return (
    <div className="space-y-3">
      <div className="card space-y-3 p-4">
        <SkeletonBlock className="h-4 w-32" />
        <SkeletonBlock className="h-24 w-full" />
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="card space-y-2 p-4">
            <SkeletonBlock className="h-6 w-14" />
            <SkeletonBlock className="h-3 w-20" />
          </div>
        ))}
      </div>
      <div className="card space-y-2.5 p-4">
        <SkeletonBlock className="h-4 w-40" />
        {Array.from({ length: 10 }).map((_, index) => (
          <SkeletonBlock key={index} className="h-2.5 w-full" />
        ))}
      </div>
    </div>
  )
}
