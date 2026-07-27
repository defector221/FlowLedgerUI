import { useEffect, useId, useRef, useState, type DragEvent, type KeyboardEvent } from 'react'
import { ImagePlus, Loader2, Trash2, Upload } from 'lucide-react'
import { Button } from '@/components/ui'
import { cn } from '@/lib/utils'
import {
  DEFAULT_IMAGE_ACCEPT,
  DEFAULT_IMAGE_ACCEPT_ATTR,
  DEFAULT_MAX_IMAGE_BYTES,
  formatBytes,
  validateImageFile,
} from './image-utils'

export type ImageUploadProps = {
  /** Controlled single-file selection (logo / form flows). */
  file?: File | null
  onChange?: (file: File | null) => void
  /** Fire-and-forget upload when files are chosen (gallery flows). */
  onFilesSelected?: (files: File[]) => void | Promise<void>
  existingUrl?: string | null
  existingLabel?: string
  pendingHint?: string
  multiple?: boolean
  disabled?: boolean
  uploading?: boolean
  accept?: string
  acceptedTypes?: string[]
  maxBytes?: number
  title?: string
  hint?: string
  footerHint?: string
  className?: string
}

export function ImageUpload({
  file = null,
  onChange,
  onFilesSelected,
  existingUrl,
  existingLabel = 'Current image',
  pendingHint = 'Ready to upload',
  multiple = false,
  disabled = false,
  uploading = false,
  accept = DEFAULT_IMAGE_ACCEPT_ATTR,
  acceptedTypes = DEFAULT_IMAGE_ACCEPT,
  maxBytes = DEFAULT_MAX_IMAGE_BYTES,
  title = 'Drag & drop images',
  hint,
  footerHint,
  className,
}: ImageUploadProps) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!file) {
      setLocalPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(file)
    setLocalPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const previewUrl = localPreviewUrl ?? existingUrl ?? null
  const showingExisting = !file && !!existingUrl
  const acceptHint =
    hint ?? `PNG, JPG, WebP or GIF · up to ${formatBytes(maxBytes)}${multiple ? ' · multiple allowed' : ''}`

  const resetInput = () => {
    if (inputRef.current) inputRef.current.value = ''
  }

  const acceptFiles = async (list: FileList | File[] | null) => {
    setError(null)
    const files = list ? Array.from(list) : []
    if (!files.length) {
      onChange?.(null)
      resetInput()
      return
    }

    const valid: File[] = []
    for (const next of files) {
      const message = validateImageFile(next, { acceptedTypes, maxBytes })
      if (message) {
        setError(message)
        resetInput()
        return
      }
      valid.push(next)
      if (!multiple) break
    }

    if (onFilesSelected) {
      await onFilesSelected(valid)
      resetInput()
      return
    }

    onChange?.(valid[0] ?? null)
  }

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    if (disabled || uploading) return
    void acceptFiles(event.dataTransfer.files)
  }

  const openPicker = () => {
    if (disabled || uploading) return
    inputRef.current?.click()
  }

  return (
    <div className={cn('space-y-2', className)}>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled || uploading}
        className="sr-only"
        onChange={(event) => void acceptFiles(event.target.files)}
      />

      {previewUrl && !onFilesSelected ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white shadow-[0_1px_2px_rgb(15_23_42/0.04)]">
          <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
            <div className="relative mx-auto grid size-28 shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-[linear-gradient(45deg,#f1f5f9_25%,transparent_25%),linear-gradient(-45deg,#f1f5f9_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#f1f5f9_75%),linear-gradient(-45deg,transparent_75%,#f1f5f9_75%)] bg-[length:16px_16px] bg-[position:0_0,0_8px,8px_-8px,-8px_0] sm:mx-0">
              <img src={previewUrl} alt="Image preview" className="max-h-full max-w-full object-contain p-2" />
            </div>
            <div className="min-w-0 flex-1 space-y-3 text-center sm:text-left">
              <div>
                <p className="truncate text-sm font-semibold text-slate-900">{file?.name ?? existingLabel}</p>
                <p className="text-xs text-slate-500">
                  {file ? `${formatBytes(file.size)} · ${pendingHint}` : 'Saved — replace anytime'}
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
                <Button type="button" variant="outline" size="sm" disabled={disabled || uploading} onClick={openPicker}>
                  <Upload className="size-3.5" />
                  {showingExisting ? 'Replace' : 'Change'}
                </Button>
                {file ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={disabled || uploading}
                    onClick={() => void acceptFiles(null)}
                  >
                    <Trash2 className="size-3.5" />
                    {existingUrl ? 'Cancel' : 'Remove'}
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
          {footerHint ? (
            <div className="border-t border-slate-100 bg-slate-50/80 px-4 py-2.5 text-xs text-slate-500">{footerHint}</div>
          ) : null}
        </div>
      ) : (
        <div
          role="button"
          tabIndex={disabled || uploading ? -1 : 0}
          aria-disabled={disabled || uploading}
          onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              openPicker()
            }
          }}
          onClick={openPicker}
          onDragEnter={(event) => {
            event.preventDefault()
            if (!disabled && !uploading) setDragging(true)
          }}
          onDragOver={(event) => {
            event.preventDefault()
            if (!disabled && !uploading) setDragging(true)
          }}
          onDragLeave={(event) => {
            event.preventDefault()
            if (event.currentTarget.contains(event.relatedTarget as Node)) return
            setDragging(false)
          }}
          onDrop={onDrop}
          className={cn(
            'group rounded-2xl border-2 border-dashed px-4 py-8 text-center transition',
            disabled || uploading ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
            dragging
              ? 'border-teal-500 bg-teal-50/70 shadow-[inset_0_0_0_1px_rgb(20_184_166/0.35)]'
              : 'border-slate-200 bg-slate-50/60 hover:border-teal-300 hover:bg-teal-50/40',
          )}
        >
          <div
            className={cn(
              'mx-auto mb-3 grid size-12 place-items-center rounded-xl transition',
              dragging ? 'bg-teal-100 text-teal-800' : 'bg-white text-teal-700 shadow-sm ring-1 ring-slate-200/80',
            )}
          >
            {uploading ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
          </div>
          <p className="text-sm font-semibold text-slate-900">
            {uploading ? 'Uploading…' : dragging ? 'Drop to upload' : title}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            or{' '}
            <span className="font-semibold text-teal-700 underline-offset-2 group-hover:underline">browse files</span>
          </p>
          <p className="mt-3 text-xs text-slate-400">{acceptHint}</p>
        </div>
      )}

      {error ? <p className="text-xs font-medium text-rose-600">{error}</p> : null}
    </div>
  )
}
