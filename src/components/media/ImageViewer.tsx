import { useEffect, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, ZoomIn } from 'lucide-react'
import { Button, Dialog, DialogContent, DialogTitle } from '@/components/ui'
import { cn } from '@/lib/utils'
import type { GalleryImage } from './types'

export type ImageViewerProps = {
  images: GalleryImage[]
  open: boolean
  index: number
  onOpenChange: (open: boolean) => void
  onIndexChange: (index: number) => void
}

export function ImageViewer({ images, open, index, onOpenChange, onIndexChange }: ImageViewerProps) {
  const safeIndex = images.length ? Math.min(Math.max(index, 0), images.length - 1) : 0
  const current = images[safeIndex]
  const hasMany = images.length > 1

  useEffect(() => {
    if (!open || !hasMany) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') onIndexChange((safeIndex - 1 + images.length) % images.length)
      if (event.key === 'ArrowRight') onIndexChange((safeIndex + 1) % images.length)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, hasMany, safeIndex, images.length, onIndexChange])

  if (!current) return null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl border-slate-800 bg-slate-950 p-0 text-white sm:p-0">
        <DialogTitle className="sr-only">{current.alt ?? `Image ${safeIndex + 1}`}</DialogTitle>
        <div className="relative flex min-h-[50vh] flex-col">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 pr-12">
            <p className="truncate text-sm font-medium text-slate-100">
              {current.alt ?? `Image ${safeIndex + 1}`}
              {current.primary ? <span className="ml-2 text-xs text-teal-300">Primary</span> : null}
            </p>
            {hasMany ? (
              <p className="shrink-0 text-xs text-slate-400">
                {safeIndex + 1} / {images.length}
              </p>
            ) : null}
          </div>

          <div className="relative flex flex-1 items-center justify-center bg-[radial-gradient(circle_at_center,#1e293b_0%,#020617_70%)] p-4 sm:p-8">
            {current.url ? (
              <img
                src={current.url}
                alt={current.alt ?? 'Preview'}
                className="max-h-[min(70vh,36rem)] max-w-full object-contain"
              />
            ) : (
              <p className="text-sm text-slate-400">Preview unavailable</p>
            )}

            {hasMany ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/40 text-white hover:bg-black/60 hover:text-white"
                  onClick={() => onIndexChange((safeIndex - 1 + images.length) % images.length)}
                  aria-label="Previous image"
                >
                  <ChevronLeft className="size-5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="absolute right-2 top-1/2 -translate-y-1/2 bg-black/40 text-white hover:bg-black/60 hover:text-white"
                  onClick={() => onIndexChange((safeIndex + 1) % images.length)}
                  aria-label="Next image"
                >
                  <ChevronRight className="size-5" />
                </Button>
              </>
            ) : null}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export function ImageThumb({
  image,
  onClick,
  className,
  actions,
}: {
  image: GalleryImage
  onClick?: () => void
  className?: string
  actions?: ReactNode
}) {
  return (
    <div
      className={cn(
        'group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50 shadow-[0_1px_2px_rgb(15_23_42/0.04)]',
        className,
      )}
    >
      <button
        type="button"
        onClick={onClick}
        className="block w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
      >
        {image.url ? (
          <img src={image.url} alt={image.alt ?? ''} className="aspect-square w-full object-cover transition group-hover:scale-[1.02]" />
        ) : (
          <div className="flex aspect-square items-center justify-center bg-slate-100 text-xs text-slate-500">No preview</div>
        )}
        <span className="pointer-events-none absolute inset-0 grid place-items-center bg-slate-950/0 opacity-0 transition group-hover:bg-slate-950/25 group-hover:opacity-100">
          <ZoomIn className="size-5 text-white drop-shadow" />
        </span>
      </button>
      {image.primary ? (
        <span className="absolute left-2 top-2 rounded-full bg-teal-700 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white shadow">
          Primary
        </span>
      ) : null}
      {actions ? <div className="absolute bottom-2 right-2 flex gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100">{actions}</div> : null}
    </div>
  )
}

/** Convenience hook-like state helper for gallery lightbox. */
export function useImageViewer(initialIndex = 0) {
  const [open, setOpen] = useState(false)
  const [index, setIndex] = useState(initialIndex)
  return {
    open,
    index,
    openAt: (i: number) => {
      setIndex(i)
      setOpen(true)
    },
    onOpenChange: setOpen,
    onIndexChange: setIndex,
  }
}
