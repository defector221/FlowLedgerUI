import { Star, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui'
import { cn } from '@/lib/utils'
import { ImageUpload } from './ImageUpload'
import { ImageThumb, ImageViewer, useImageViewer } from './ImageViewer'
import type { GalleryImage } from './types'

export type ImageGalleryProps = {
  images: GalleryImage[]
  canWrite?: boolean
  uploading?: boolean
  multiple?: boolean
  emptyTitle?: string
  className?: string
  onUpload?: (files: File[]) => void | Promise<void>
  onRemove?: (id: string) => void | Promise<void>
  removingId?: string | null
}

export function ImageGallery({
  images,
  canWrite = false,
  uploading = false,
  multiple = true,
  emptyTitle = 'Drag & drop product images',
  className,
  onUpload,
  onRemove,
  removingId,
}: ImageGalleryProps) {
  const viewer = useImageViewer()
  const viewable = images.filter((img) => !!img.url)

  return (
    <div className={cn('space-y-4', className)}>
      {canWrite && onUpload ? (
        <ImageUpload
          multiple={multiple}
          uploading={uploading}
          title={emptyTitle}
          onFilesSelected={onUpload}
        />
      ) : null}

      {images.length ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {images.map((image, index) => {
            const viewIndex = viewable.findIndex((item) => item.id === image.id)
            return (
              <ImageThumb
                key={image.id}
                image={image}
                onClick={() => {
                  if (viewIndex >= 0) viewer.openAt(viewIndex)
                }}
                actions={
                  canWrite && onRemove ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-8 bg-white/95 px-2 text-rose-600 shadow-sm hover:bg-white hover:text-rose-700"
                      disabled={removingId === image.id}
                      onClick={(event) => {
                        event.stopPropagation()
                        void onRemove(image.id)
                      }}
                      aria-label="Remove image"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  ) : null
                }
              />
            )
          })}
        </div>
      ) : !canWrite ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center text-sm text-slate-500">
          No images yet.
        </div>
      ) : null}

      {images.some((img) => img.primary) ? (
        <p className="flex items-center gap-1.5 text-xs text-slate-500">
          <Star className="size-3.5 fill-teal-600 text-teal-600" />
          Primary image is used on catalogs and documents.
        </p>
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
