import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download, ExternalLink, Loader2, RefreshCw } from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { PaginationControls } from '@/components/ui/PaginationControls'
import { Button, Card, CardContent } from '@/components/ui'
import { getApiErrorMessage } from '@/lib/api-error'
import { migrationApi } from '@/services/api'
import type { ImportJobResponse } from '@/types/api'
import { MODULE_LABELS } from './constants'

type ImportHistoryTableProps = {
  onOpenJob?: (job: ImportJobResponse) => void
}

export function ImportHistoryTable({ onOpenJob }: ImportHistoryTableProps) {
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(20)

  const historyQuery = useQuery({
    queryKey: ['migration', 'history', page, size],
    queryFn: () => migrationApi.history({ page, size }),
  })

  const rows = historyQuery.data?.content ?? []

  return (
    <Card>
      <CardContent className="p-0">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Import history</h3>
            <p className="text-xs text-slate-500">Past migration jobs for this organization.</p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={historyQuery.isFetching}
            onClick={() => void historyQuery.refetch()}
          >
            <RefreshCw className={`size-3.5 ${historyQuery.isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>

        {historyQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
            <Loader2 className="size-4 animate-spin" />
            Loading history…
          </div>
        ) : historyQuery.isError ? (
          <p className="px-6 py-12 text-sm text-rose-600">{getApiErrorMessage(historyQuery.error)}</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Module</th>
                    <th className="px-4 py-3">File</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Rows</th>
                    <th className="px-4 py-3">Created</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((job) => (
                    <tr key={job.id} className="border-t border-slate-100">
                      <td className="px-4 py-3 font-medium text-slate-800">{MODULE_LABELS[job.module]}</td>
                      <td className="max-w-[14rem] truncate px-4 py-3 text-slate-600">{job.fileName ?? '—'}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={job.status} />
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-600">
                        {job.successRows}/{job.totalRows}
                        {job.errorRows ? <span className="ml-1 text-rose-600">({job.errorRows} err)</span> : null}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {formatDistanceToNow(new Date(job.createdAt), { addSuffix: true })}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-1">
                          {onOpenJob ? (
                            <Button type="button" variant="ghost" size="sm" onClick={() => onOpenJob(job)}>
                              <ExternalLink className="size-3.5" />
                              Open
                            </Button>
                          ) : null}
                          <ReportButton jobId={job.id} />
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!rows.length ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-12 text-center text-sm text-slate-500">
                        No import jobs yet.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
            {historyQuery.data ? (
              <PaginationControls
                page={page}
                size={size}
                totalElements={historyQuery.data.totalElements}
                totalPages={historyQuery.data.totalPages}
                busy={historyQuery.isFetching}
                onPageChange={setPage}
                onSizeChange={(next) => {
                  setSize(next)
                  setPage(0)
                }}
              />
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  )
}

function StatusBadge({ status }: { status: ImportJobResponse['status'] }) {
  const tone =
    status === 'COMPLETED'
      ? 'bg-emerald-50 text-emerald-700'
      : status === 'COMPLETED_WITH_ERRORS'
        ? 'bg-amber-50 text-amber-800'
        : status === 'FAILED'
          ? 'bg-rose-50 text-rose-700'
          : 'bg-slate-100 text-slate-700'
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>{status}</span>
}

function ReportButton({ jobId }: { jobId: string }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={async () => {
        try {
          const report = await migrationApi.getReport(jobId)
          const blob = new Blob([JSON.stringify(report.summary, null, 2)], { type: 'application/json' })
          const url = URL.createObjectURL(blob)
          const a = document.createElement('a')
          a.href = url
          a.download = `import-report-${jobId.slice(0, 8)}.json`
          a.click()
          URL.revokeObjectURL(url)
        } catch {
          // ignore — toast handled by caller if needed
        }
      }}
    >
      <Download className="size-3.5" />
      Report
    </Button>
  )
}
