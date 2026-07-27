import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { PaginationControls } from '@/components/ui/PaginationControls'
import { Card, CardContent } from '@/components/ui'
import { getApiErrorMessage } from '@/lib/api-error'
import { migrationApi } from '@/services/api'
import type { ImportPreviewRow } from '@/types/api'
import { rowStatusClass } from './ColumnMappingGrid'

type PreviewGridProps = {
  jobId: string
  editable?: boolean
}

export function PreviewGrid({ jobId, editable }: PreviewGridProps) {
  const queryClient = useQueryClient()
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(20)

  const previewQuery = useQuery({
    queryKey: ['migration', 'preview', jobId, page, size],
    queryFn: () => migrationApi.preview(jobId, { page, size }),
    enabled: !!jobId,
  })

  const patchRow = useMutation({
    mutationFn: ({ rowNo, payload }: { rowNo: number; payload: Record<string, unknown> }) =>
      migrationApi.updateRow(jobId, rowNo, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['migration', 'preview', jobId] })
      toast.success('Row updated')
    },
    onError: (e) => toast.error(getApiErrorMessage(e)),
  })

  const rows = previewQuery.data?.content ?? []
  const columns = collectColumns(rows)

  return (
    <Card>
      <CardContent className="space-y-4 p-0">
        <div className="border-b border-slate-100 px-6 py-4">
          <h3 className="text-sm font-semibold text-slate-900">Import preview</h3>
          <p className="text-xs text-slate-500">Rows with validation errors are highlighted. Fix inline before committing.</p>
        </div>

        {previewQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
            <Loader2 className="size-4 animate-spin" />
            Loading preview…
          </div>
        ) : previewQuery.isError ? (
          <div className="flex items-center gap-2 px-6 py-12 text-sm text-rose-600">
            <AlertCircle className="size-4 shrink-0" />
            {getApiErrorMessage(previewQuery.error)}
          </div>
        ) : (
          <>
            <div className="scrollbar-panel max-h-[28rem] overflow-auto">
              <table className="min-w-full text-sm">
                <thead className="sticky top-0 z-10 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">#</th>
                    <th className="px-4 py-3">Status</th>
                    {columns.map((col) => (
                      <th key={col} className="px-4 py-3">
                        {col}
                      </th>
                    ))}
                    <th className="px-4 py-3">Errors</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <PreviewRow
                      key={row.rowNumber}
                      row={row}
                      columns={columns}
                      editable={editable}
                      busy={patchRow.isPending}
                      onSave={(payload) => patchRow.mutate({ rowNo: row.rowNumber, payload })}
                    />
                  ))}
                  {!rows.length ? (
                    <tr>
                      <td colSpan={columns.length + 3} className="px-4 py-12 text-center text-sm text-slate-500">
                        No preview rows available.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
            {previewQuery.data ? (
              <PaginationControls
                page={page}
                size={size}
                totalElements={previewQuery.data.totalElements}
                totalPages={previewQuery.data.totalPages}
                busy={previewQuery.isFetching}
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

function collectColumns(rows: ImportPreviewRow[]) {
  const keys = new Set<string>()
  for (const row of rows) {
    Object.keys(row.normalized ?? {}).forEach((k) => keys.add(k))
    Object.keys(row.raw ?? {}).forEach((k) => keys.add(k))
  }
  return Array.from(keys).slice(0, 12)
}

function PreviewRow({
  row,
  columns,
  editable,
  busy,
  onSave,
}: {
  row: ImportPreviewRow
  columns: string[]
  editable?: boolean
  busy?: boolean
  onSave: (payload: Record<string, unknown>) => void
}) {
  const hasError = row.status === 'ERROR' || row.errors.some((e) => e.severity === 'ERROR')
  const data = { ...row.raw, ...row.normalized }

  return (
    <tr className={rowStatusClass(row.status)}>
      <td className="px-4 py-2 font-mono text-xs">{row.rowNumber}</td>
      <td className="px-4 py-2 text-xs font-medium uppercase">{row.status}</td>
      {columns.map((col) => (
        <td key={col} className="max-w-[12rem] truncate px-4 py-2 font-mono text-xs">
          {editable && hasError ? (
            <input
              className="h-8 w-full min-w-[6rem] rounded-lg border border-slate-200 bg-white px-2 text-xs"
              defaultValue={String(data[col] ?? '')}
              disabled={busy}
              onBlur={(e) => {
                const value = e.target.value
                if (String(data[col] ?? '') !== value) onSave({ [col]: value })
              }}
            />
          ) : (
            String(data[col] ?? '')
          )}
        </td>
      ))}
      <td className="max-w-xs px-4 py-2 text-xs text-rose-700">
        {row.errors.length
          ? row.errors.map((e, i) => (
              <span key={i} className="block">
                {e.field}: {e.message}
              </span>
            ))
          : (row.message ?? '—')}
      </td>
    </tr>
  )
}
