import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Package } from 'lucide-react'
import { Button } from '@/components/ui'
import { cn } from '@/lib/utils'
import { ImageViewer, useImageViewer } from './ImageViewer'
import type { GalleryImage } from './types'

const SIZE_STYLES = {
  sm: 'h-40 w-40',
  md: 'h-[17.5rem] w-full max-w-[28rem]',
  lg: 'h-[22rem] w-full max-w-[32rem]',
  /** Fills parent column — square product gallery */
  hero: 'w-full',
} as const

export type ImageCarouselProps = {
  images: GalleryImage[]
  className?: string
  size?: keyof typeof SIZE_STYLES
  /** stacked = thumbs below; gallery = vertical thumbs beside main image */
  layout?: 'stacked' | 'gallery'
  emptyLabel?: string
  autoPlay?: boolean
  autoPlayInterval?: number
}

export function ImageCarousel({
  images,
  className,
  size = 'md',
  layout = 'stacked',
  emptyLabel = 'No image',
  autoPlay = true,
  autoPlayInterval = 4500,
}: ImageCarouselProps) {
  const viewable = images.filter((img) => !!img.url)
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [fading, setFading] = useState(false)
  const viewer = useImageViewer()
  const intervalRef = useRef<number | null>(null)
  const isHero = size === 'hero' || layout === 'gallery'

  useEffect(() => {
    setIndex(0)
  }, [images])

  const go = useCallback(
    (next: number) => {
      if (!viewable.length) return
      setFading(true)
      window.setTimeout(() => {
        setIndex(((next % viewable.length) + viewable.length) % viewable.length)
        setFading(false)
      }, 150)
    },
    [viewable.length],
  )

  const goNext = useCallback(() => {
    setFading(true)
    window.setTimeout(() => {
      setIndex((prev) => (prev + 1) % viewable.length)
      setFading(false)
    }, 150)
  }, [viewable.length])

  const goPrev = useCallback(() => {
    setFading(true)
    window.setTimeout(() => {
      setIndex((prev) => (prev - 1 + viewable.length) % viewable.length)
      setFading(false)
    }, 150)
  }, [viewable.length])

  useEffect(() => {
    if (!autoPlay || viewable.length <= 1 || paused || viewer.open) {
      if (intervalRef.current != null) {
        window.clearInterval(intervalRef.current)
        intervalRef.current = null
      }
      return
    }

    intervalRef.current = window.setInterval(goNext, autoPlayInterval)

    return () => {
      if (intervalRef.current != null) {
        window.clearInterval(intervalRef.current)
        intervalRef.current = null
      }
    }
  }, [autoPlay, autoPlayInterval, goNext, paused, viewable.length, viewer.open])

  if (!viewable.length) {
    return (
      <div
        className={cn(
          'grid place-items-center rounded-lg border border-slate-200 bg-slate-50 text-slate-400',
          isHero ? 'aspect-square w-full' : SIZE_STYLES[size],
          className,
        )}
      >
        <div className="text-center">
          <Package className="mx-auto mb-2 size-9 opacity-40" strokeWidth={1.25} />
          <p className="text-xs font-medium text-slate-500">{emptyLabel}</p>
        </div>
      </div>
    )
  }

  const safeIndex = Math.min(Math.max(index, 0), viewable.length - 1)
  const current = viewable[safeIndex]
  const hasMany = viewable.length > 1

  const thumbButton = (image: GalleryImage, i: number, vertical: boolean) => (
    <button
      key={image.id}
      type="button"
      onClick={() => go(i)}
      className={cn(
        'shrink-0 overflow-hidden rounded-md border bg-white transition',
        vertical ? 'size-11' : 'size-12',
        i === safeIndex
          ? 'border-teal-600 ring-2 ring-teal-600/20'
          : 'border-slate-200 opacity-70 hover:border-slate-300 hover:opacity-100',
      )}
      aria-label={`Show image ${i + 1}`}
      aria-current={i === safeIndex}
    >
      <img src={image.url!} alt="" className="h-full w-full object-cover" />
    </button>
  )

  const stage = (
    <div
      className={cn(
        'relative overflow-hidden rounded-lg border border-slate-200 bg-white',
        isHero ? 'aspect-square w-full' : 'h-full w-full',
      )}
    >
      <button
        type="button"
        className="absolute inset-0 block focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-500"
        onClick={() => viewer.openAt(safeIndex)}
        aria-label="Open image gallery"
      >
        <img
          src={current.url!}
          alt={current.alt ?? `Image ${safeIndex + 1}`}
          className={cn(
            'h-full w-full object-contain p-2 transition-opacity duration-200',
            isHero ? 'p-3' : 'p-3',
            fading ? 'opacity-0' : 'opacity-100',
          )}
        />
      </button>

      {hasMany ? (
        <>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="absolute left-1.5 top-1/2 z-10 size-7 -translate-y-1/2 rounded-full bg-white/90 p-0 text-slate-600 shadow-sm hover:bg-white"
            onClick={(event) => {
              event.stopPropagation()
              goPrev()
            }}
            aria-label="Previous image"
          >
            <ChevronLeft className="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="absolute right-1.5 top-1/2 z-10 size-7 -translate-y-1/2 rounded-full bg-white/90 p-0 text-slate-600 shadow-sm hover:bg-white"
            onClick={(event) => {
              event.stopPropagation()
              goNext()
            }}
            aria-label="Next image"
          >
            <ChevronRight className="size-3.5" />
          </Button>
          {!isHero ? (
            <div className="absolute bottom-2.5 left-0 right-0 flex justify-center gap-1">
              {viewable.map((image, i) => (
                <button
                  key={image.id}
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation()
                    go(i)
                  }}
                  className={cn(
                    'h-1 rounded-full transition-all',
                    i === safeIndex ? 'w-4 bg-teal-600' : 'w-1 bg-slate-300',
                  )}
                  aria-label={`Go to image ${i + 1}`}
                />
              ))}
            </div>
          ) : null}
          <p className="absolute right-2 top-2 rounded bg-slate-900/55 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-white">
            {safeIndex + 1}/{viewable.length}
          </p>
        </>
      ) : null}
    </div>
  )

  return (
    <div
      className={cn(isHero ? 'w-full' : 'mx-auto w-full', className)}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      {layout === 'gallery' ? (
        <div className="flex gap-2.5">
          {hasMany ? (
            <div className="flex max-h-[16.5rem] flex-col gap-2 overflow-y-auto py-0.5">
              {viewable.map((image, i) => thumbButton(image, i, true))}
            </div>
          ) : null}
          <div className="min-w-0 flex-1">{stage}</div>
        </div>
      ) : (
        <div className={cn('relative', !isHero && SIZE_STYLES[size])}>
          {stage}
        </div>
      )}

      {hasMany && layout === 'stacked' ? (
        <div className={cn('mt-2.5 flex gap-2 overflow-x-auto pb-0.5', isHero ? '' : 'mx-auto max-w-[32rem]')}>
          {viewable.map((image, i) => thumbButton(image, i, false))}
        </div>
      ) : null}

      <ImageViewer
        images={viewable}
        open={viewer.open}
        index={viewer.index}
        onOpenChange={viewer.onOpenChange}
        onIndexChange={viewer.onIndexChange}
      />
    </div>
  )
}
