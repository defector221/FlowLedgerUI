import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, Loader2, XCircle } from 'lucide-react'
import { Card, CardContent } from '@/components/ui'
import { cn } from '@/lib/utils'
import { migrationApi } from '@/services/api'
import type { ImportJobResponse, ImportJobStatus } from '@/types/api'
import { MODULE_LABELS } from './constants'

type ImportProgressPanelProps = {
  jobId: string
  onComplete?: (job: ImportJobResponse) => void
}

const TERMINAL: ImportJobStatus[] = ['COMPLETED', 'COMPLETED_WITH_ERRORS', 'FAILED']

export function ImportProgressPanel({ jobId, onComplete }: ImportProgressPanelProps) {
  const jobQuery = useQuery({
    queryKey: ['migration', 'job', jobId],
    queryFn: () => migrationApi.getJob(jobId),
    enabled: !!jobId,
    refetchInterval: (query) => {
      const status = query.state.data?.status
      if (!status || TERMINAL.includes(status)) return false
      return 2000
    },
  })

  const job = jobQuery.data

  useEffect(() => {
    if (job && TERMINAL.includes(job.status)) onComplete?.(job)
  }, [job, onComplete])

  if (!job) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
          <Loader2 className="size-4 animate-spin" />
          Preparing import…
        </CardContent>
      </Card>
    )
  }

  const pct = Math.min(100, Math.max(0, Number(job.progressPct) || 0))
  const running = job.status === 'RUNNING' || job.status === 'QUEUED'
  const failed = job.status === 'FAILED'
  const done = job.status === 'COMPLETED' || job.status === 'COMPLETED_WITH_ERRORS'

  return (
    <Card>
      <CardContent className="space-y-5 p-6">
        <div className="flex items-start gap-3">
          {running ? (
            <Loader2 className="mt-0.5 size-5 animate-spin text-teal-600" />
          ) : failed ? (
            <XCircle className="mt-0.5 size-5 text-rose-600" />
          ) : done ? (
            <CheckCircle2 className="mt-0.5 size-5 text-emerald-600" />
          ) : (
            <Loader2 className="mt-0.5 size-5 animate-spin text-slate-400" />
          )}
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-slate-900">
              {running ? 'Import in progress' : failed ? 'Import failed' : done ? 'Import finished' : 'Queued for import'}
            </h3>
            <p className="text-xs text-slate-500">
              {MODULE_LABELS[job.module]} · {job.fileName ?? job.id.slice(0, 8)}
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">{job.status}</span>
        </div>

        <div>
          <div className="mb-1 flex justify-between text-xs text-slate-500">
            <span>
              {job.processedRows.toLocaleString()} / {job.totalRows.toLocaleString()} rows
            </span>
            <span>{pct.toFixed(0)}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
            <div
              className={cn('h-full rounded-full transition-all duration-500', failed ? 'bg-rose-500' : 'bg-teal-600')}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Success" value={job.successRows} tone="success" />
          <Stat label="Errors" value={job.errorRows} tone="error" />
          <Stat label="Skipped" value={job.skippedRows} />
          <Stat label="Total" value={job.totalRows} />
        </div>

        {job.errorSummary ? (
          <p className="rounded-lg border border-rose-100 bg-rose-50 px-3 py-2 text-xs text-rose-800">{job.errorSummary}</p>
        ) : null}
      </CardContent>
    </Card>
  )
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string
  value: number
  tone?: 'success' | 'error'
}) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2">
      <p className="text-[10px] uppercase tracking-wide text-slate-500">{label}</p>
      <p
        className={cn(
          'text-lg font-semibold tabular-nums',
          tone === 'success' && 'text-emerald-700',
          tone === 'error' && 'text-rose-700',
          !tone && 'text-slate-900',
        )}
      >
        {value.toLocaleString()}
      </p>
    </div>
  )
}
