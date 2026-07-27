import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { approvalApi } from '@/services/api'
import { getApiErrorMessage } from '@/lib/api-error'
import { currency } from '@/lib/utils'
import { ListPageShell, ListPanelMessage, ListTablePanel, PageHeader } from '@/components/layout/PageChrome'
import { ActivityPagination } from '@/features/audit/components/ActivityPagination'
import { Button, Label, Select, SelectContent, SelectItem, SelectTrigger, Table } from '@/components/ui'
import type { ApprovalStatus } from '@/types/api'

const STATUSES: ApprovalStatus[] = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']

function entityLink(entityType: string, entityId: string) {
  if (entityType === 'VOUCHER') return `/accounting/vouchers/${entityId}`
  return null
}

export function ApprovalsPage() {
  const qc = useQueryClient()
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(20)
  const [status, setStatus] = useState<ApprovalStatus | ''>('PENDING')

  const params = useMemo(
    () => ({
      page,
      size,
      ...(status ? { status } : {}),
    }),
    [page, size, status],
  )

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['approvals', params],
    queryFn: () => approvalApi.inbox(params),
    placeholderData: (previous) => previous,
  })

  const approve = useMutation({
    mutationFn: (id: string) => approvalApi.approve(id),
    onSuccess: async () => {
      toast.success('Approved')
      await qc.invalidateQueries({ queryKey: ['approvals'] })
    },
    onError: (e) => toast.error(getApiErrorMessage(e)),
  })
  const reject = useMutation({
    mutationFn: (id: string) => approvalApi.reject(id),
    onSuccess: async () => {
      toast.success('Rejected')
      await qc.invalidateQueries({ queryKey: ['approvals'] })
    },
    onError: (e) => toast.error(getApiErrorMessage(e)),
  })

  const rows = data?.content ?? []
  const totalElements = data?.totalElements ?? 0
  const totalPages = Math.max(1, data?.totalPages ?? 1)

  return (
    <ListPageShell
      header={
        <PageHeader
          title="Approvals"
          subtitle="Review pending approval requests across documents."
          actions={
            <Button variant="outline" onClick={() => void refetch()} disabled={isFetching}>
              <RefreshCw className={`size-4 ${isFetching ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          }
        />
      }
    >
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
        <div className="min-w-[10rem]">
          <Label>Status</Label>
          <Select
            value={status || undefined}
            onValueChange={(v) => {
              setStatus((v as ApprovalStatus) || '')
              setPage(0)
            }}
          >
            <SelectTrigger>
              <span className="truncate text-sm">{status || 'All statuses'}</span>
            </SelectTrigger>
            <SelectContent>
              {STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {status ? (
          <Button
            variant="outline"
            onClick={() => {
              setStatus('')
              setPage(0)
            }}
          >
            Clear
          </Button>
        ) : null}
      </div>

      <ListTablePanel
        footer={
          <ActivityPagination
            page={page}
            size={size}
            totalElements={totalElements}
            totalPages={totalPages}
            busy={isFetching}
            onPageChange={setPage}
            onSizeChange={(next) => {
              setSize(next)
              setPage(0)
            }}
          />
        }
      >
        {isLoading ? (
          <ListPanelMessage>
            <p className="text-sm text-slate-500">Loading…</p>
          </ListPanelMessage>
        ) : (
          <Table fill stickyHeader>
            <thead>
              <tr className="text-left text-[0.7rem] uppercase tracking-wide text-slate-500">
                <th className="px-5 py-3 font-semibold">Entity</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 font-semibold">Level</th>
                <th className="px-5 py-3 text-right font-semibold">Amount</th>
                <th className="px-5 py-3 font-semibold">Requested</th>
                <th className="px-5 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const href = entityLink(row.entityType, row.entityId)
                return (
                  <tr key={row.id} className="border-t border-slate-100 text-[0.875rem]">
                    <td className="px-5 py-3">
                      {href ? (
                        <Link className="font-semibold text-teal-700 hover:underline" to={href}>
                          {row.entityType}
                        </Link>
                      ) : (
                        <span className="font-semibold text-slate-800">{row.entityType}</span>
                      )}
                      <p className="font-mono text-[0.7rem] text-slate-500">{row.entityId}</p>
                    </td>
                    <td className="px-5 py-3">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[0.7rem] font-semibold text-slate-700">
                        {row.status}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      {row.currentLevel}/{row.totalLevels}
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums">{currency(Number(row.amount ?? 0))}</td>
                    <td className="px-5 py-3 text-slate-600">
                      {row.requestedAt ? new Date(row.requestedAt).toLocaleString() : '—'}
                    </td>
                    <td className="px-5 py-3">
                      {row.status === 'PENDING' ? (
                        <div className="flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            onClick={() => approve.mutate(row.id)}
                            disabled={approve.isPending || reject.isPending}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => reject.mutate(row.id)}
                            disabled={approve.isPending || reject.isPending}
                          >
                            Reject
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500">{row.remarks ?? '—'}</span>
                      )}
                    </td>
                  </tr>
                )
              })}
              {!rows.length && (
                <tr>
                  <td colSpan={6} className="py-16 text-center text-sm text-slate-500">
                    No approval requests.
                  </td>
                </tr>
              )}
            </tbody>
          </Table>
        )}
      </ListTablePanel>
    </ListPageShell>
  )
}
