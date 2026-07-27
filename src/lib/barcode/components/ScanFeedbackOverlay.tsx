type Props = {
  message: string | null
  variant?: 'info' | 'success' | 'error'
}

export function ScanFeedbackOverlay({ message, variant = 'info' }: Props) {
  if (!message) return null
  const colors =
    variant === 'success'
      ? 'border-emerald-500/40 bg-emerald-950/90 text-emerald-100'
      : variant === 'error'
        ? 'border-rose-500/40 bg-rose-950/90 text-rose-100'
        : 'border-teal-500/40 bg-slate-900/95 text-teal-100'

  return (
    <div
      className={`pointer-events-none fixed bottom-24 left-1/2 z-[200] -translate-x-1/2 rounded-xl border px-4 py-2 text-sm font-medium shadow-lg ${colors}`}
      role="status"
    >
      {message}
    </div>
  )
}
