export const DEFAULT_IMAGE_ACCEPT = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']
export const DEFAULT_IMAGE_ACCEPT_ATTR = 'image/png,image/jpeg,image/webp,image/gif'
export const DEFAULT_MAX_IMAGE_BYTES = 5 * 1024 * 1024

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function isAcceptedImage(file: File, acceptedTypes: string[]) {
  if (acceptedTypes.includes(file.type)) return true
  return /\.(png|jpe?g|webp|gif|svg)$/i.test(file.name)
}

export function validateImageFile(
  file: File,
  options?: { acceptedTypes?: string[]; maxBytes?: number; label?: string },
): string | null {
  const acceptedTypes = options?.acceptedTypes ?? DEFAULT_IMAGE_ACCEPT
  const maxBytes = options?.maxBytes ?? DEFAULT_MAX_IMAGE_BYTES
  const label = options?.label ?? 'Image'
  if (!isAcceptedImage(file, acceptedTypes)) {
    return `Use a PNG, JPG, WebP, or GIF image.`
  }
  if (file.size > maxBytes) {
    return `${label} must be ${formatBytes(maxBytes)} or smaller.`
  }
  return null
}
