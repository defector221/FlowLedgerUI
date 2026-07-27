import { ImageUpload } from '@/components/media'

const LOGO_ACCEPT = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/svg+xml']
const LOGO_ACCEPT_ATTR = 'image/png,image/jpeg,image/webp,image/svg+xml'
const LOGO_MAX_BYTES = 2 * 1024 * 1024

type LogoUploadZoneProps = {
  file: File | null
  onChange: (file: File | null) => void
  /** Already-saved logo URL (blob or remote) when no new file is selected. */
  existingUrl?: string | null
  /** Shown under the file name when a new file is selected. */
  pendingHint?: string
  className?: string
}

/** Thin wrapper around shared ImageUpload for organization logos. */
export function LogoUploadZone({
  file,
  onChange,
  existingUrl,
  pendingHint = 'Ready to upload',
  className,
}: LogoUploadZoneProps) {
  return (
    <ImageUpload
      file={file}
      onChange={onChange}
      existingUrl={existingUrl}
      existingLabel="Current organization logo"
      pendingHint={pendingHint}
      acceptedTypes={LOGO_ACCEPT}
      accept={LOGO_ACCEPT_ATTR}
      maxBytes={LOGO_MAX_BYTES}
      title="Drag & drop your logo"
      hint="PNG, JPG, WebP or SVG · up to 2 MB"
      footerHint="Preview — this logo appears on invoices and documents."
      className={className}
    />
  )
}
