import { Button, Card, CardContent } from '@/components/ui'
import type { AllocationCandidate } from '@/types/api'

type Props = {
  open: boolean
  title?: string
  description?: string
  productName?: string | null
  candidates: AllocationCandidate[]
  busy?: boolean
  onSelect: (batchId: string) => void
  onCancel: () => void
}

function formatDate(value: string | null | undefined) {
  if (!value) return '—'
  return value
}

export function InventorySelectionModal({
  open,
  title = 'Select inventory batch',
  description = 'Multiple batches are available. Choose which batch to sell from.',
  productName,
  candidates,
  busy,
  onSelect,
  onCancel,
}: Props) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-[96] flex items-end justify-center bg-black/70 p-4 sm:items-center">
      <Card className="w-full max-w-lg border-white/10 bg-slate-900 text-white shadow-2xl">
        <CardContent className="space-y-4 p-5">
          <div>
            <h2 className="text-lg font-semibold">{title}</h2>
            <p className="mt-1 text-sm text-slate-400">{description}</p>
            {productName ? <p className="mt-2 text-sm font-medium text-teal-200">{productName}</p> : null}
          </div>
          <div className="max-h-72 space-y-2 overflow-auto">
            {candidates.map((candidate) => (
              <button
                key={candidate.batchId}
                type="button"
                disabled={busy}
                className="flex w-full flex-col rounded-lg border border-white/10 bg-white/5 px-3 py-3 text-left hover:border-teal-500/40 hover:bg-white/10 disabled:opacity-50"
                onClick={() => onSelect(candidate.batchId)}
              >
                <span className="font-medium">{candidate.batchNumber ?? candidate.batchId}</span>
                <span className="mt-1 text-xs text-slate-400">
                  Qty {Number(candidate.availableQty).toLocaleString()}
                  {candidate.expiryDate ? ` · Exp ${formatDate(candidate.expiryDate)}` : ''}
                  {candidate.receivedDate ? ` · Received ${formatDate(candidate.receivedDate)}` : ''}
                  {candidate.lotNumber ? ` · Lot ${candidate.lotNumber}` : ''}
                </span>
              </button>
            ))}
          </div>
          <Button variant="ghost" className="w-full text-slate-300 hover:bg-white/10" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
