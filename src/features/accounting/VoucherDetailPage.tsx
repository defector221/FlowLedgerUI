import type { ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { documentCollabApi, accountingApi, voucherApi } from '@/services/api'
import { getApiErrorMessage } from '@/lib/api-error'
import { currency } from '@/lib/utils'
import { PageHeader } from '@/components/layout/PageChrome'
import { Button, Card, CardContent, CardHeader, Table } from '@/components/ui'
import type { AccountResponse, DocumentHistoryEntry, VoucherStatus } from '@/types/api'

function money(n?: number | null) {
  return currency(Number(n ?? 0))
}

function statusTone(status: VoucherStatus | string) {
  if (status === 'POSTED') return 'bg-emerald-50 text-emerald-800'
  if (status === 'APPROVED') return 'bg-sky-50 text-sky-800'
  if (status === 'DRAFT') return 'bg-slate-100 text-slate-700'
  if (status === 'CANCELLED' || status === 'REVERSED') return 'bg-rose-50 text-rose-800'
  return 'bg-slate-100 text-slate-700'
}

export function VoucherDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()

  const { data, refetch, isLoading } = useQuery({
    queryKey: ['vouchers', id],
    queryFn: () => voucherApi.get(id),
    enabled: !!id,
  })

  const { data: accounts = [] } = useQuery({
    queryKey: ['accounting', 'accounts'],
    queryFn: () => accountingApi.listAccounts() as Promise<AccountResponse[]>,
  })

  const timeline = useQuery({
    queryKey: ['document-history', 'VOUCHER', id],
    queryFn: () => documentCollabApi.timeline('VOUCHER', id),
    enabled: !!id,
  })

  const accountById = Object.fromEntries(accounts.map((a) => [a.id, a]))

  const invalidate = async () => {
    await qc.invalidateQueries({ queryKey: ['vouchers'] })
    await refetch()
    await timeline.refetch()
  }

  const approve = useMutation({
    mutationFn: () => voucherApi.approve(id),
    onSuccess: async () => {
      toast.success('Voucher approved')
      await invalidate()
    },
    onError: (e) => toast.error(getApiErrorMessage(e)),
  })
  const post = useMutation({
    mutationFn: () => voucherApi.post(id),
    onSuccess: async () => {
      toast.success('Voucher posted')
      await invalidate()
    },
    onError: (e) => toast.error(getApiErrorMessage(e)),
  })
  const reverse = useMutation({
    mutationFn: () => voucherApi.reverse(id),
    onSuccess: async (result) => {
      toast.success('Voucher reversed')
      await invalidate()
      if (result.voucherId && result.voucherId !== id) {
        navigate(`/accounting/vouchers/${result.voucherId}`)
      }
    },
    onError: (e) => toast.error(getApiErrorMessage(e)),
  })
  const cancel = useMutation({
    mutationFn: () => voucherApi.cancel(id),
    onSuccess: async () => {
      toast.success('Voucher cancelled')
      await invalidate()
    },
    onError: (e) => toast.error(getApiErrorMessage(e)),
  })
  const duplicate = useMutation({
    mutationFn: () => voucherApi.duplicate(id),
    onSuccess: (created) => {
      toast.success('Voucher duplicated as draft')
      navigate(`/accounting/vouchers/${created.id}/edit`)
    },
    onError: (e) => toast.error(getApiErrorMessage(e)),
  })

  if (isLoading || !data) {
    return <p className="text-sm text-slate-500">Loading…</p>
  }

  const busy = approve.isPending || post.isPending || reverse.isPending || cancel.isPending || duplicate.isPending

  return (
    <div className="space-y-6">
      <PageHeader
        title={data.voucherNumber}
        subtitle={`${data.voucherDate} · ${data.voucherType.replaceAll('_', ' ')} · ${data.status}`}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/accounting/vouchers">Back</Link>
            </Button>
            {data.status === 'DRAFT' ? (
              <>
                <Button variant="outline" asChild>
                  <Link to={`/accounting/vouchers/${id}/edit`}>Edit</Link>
                </Button>
                <Button variant="outline" onClick={() => approve.mutate()} disabled={busy}>
                  Approve
                </Button>
                <Button variant="outline" onClick={() => cancel.mutate()} disabled={busy}>
                  Cancel
                </Button>
              </>
            ) : null}
            {data.status === 'APPROVED' ? (
              <Button onClick={() => post.mutate()} disabled={busy}>
                Post
              </Button>
            ) : null}
            {data.status === 'POSTED' ? (
              <Button variant="outline" onClick={() => reverse.mutate()} disabled={busy}>
                Reverse
              </Button>
            ) : null}
            <Button variant="outline" onClick={() => duplicate.mutate()} disabled={busy}>
              Duplicate
            </Button>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardContent className="grid gap-3 p-5 sm:grid-cols-2">
            <Meta label="Status">
              <span className={`rounded-full px-2 py-0.5 text-[0.7rem] font-semibold ${statusTone(data.status)}`}>
                {data.status}
              </span>
            </Meta>
            <Meta label="Narration">{data.narration ?? '—'}</Meta>
            <Meta label="Total debit">{money(data.totalDebit)}</Meta>
            <Meta label="Total credit">{money(data.totalCredit)}</Meta>
            {data.journalEntryId ? (
              <Meta label="Journal">
                <Link
                  className="font-medium text-teal-700 hover:underline"
                  to={`/accounting/journals/${data.journalEntryId}`}
                >
                  Open journal
                </Link>
              </Meta>
            ) : null}
            {data.reversalOfId ? (
              <Meta label="Reversal of">
                <Link
                  className="font-medium text-teal-700 hover:underline"
                  to={`/accounting/vouchers/${data.reversalOfId}`}
                >
                  View original
                </Link>
              </Meta>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <p className="text-sm font-semibold text-slate-800">Timeline</p>
          </CardHeader>
          <CardContent className="space-y-3 p-5 pt-0">
            {(timeline.data ?? []).length ? (
              (timeline.data as DocumentHistoryEntry[]).map((entry) => (
                <div key={entry.id} className="border-l-2 border-teal-200 pl-3">
                  <p className="text-sm font-medium text-slate-800">{entry.summary}</p>
                  <p className="text-xs text-slate-500">
                    {entry.eventType} · {new Date(entry.occurredAt).toLocaleString()}
                  </p>
                </div>
              ))
            ) : (
              <p className="text-sm text-slate-500">No history yet.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <thead>
              <tr className="text-left text-[0.7rem] uppercase tracking-wide text-slate-500">
                <th className="px-5 py-3 font-semibold">Account</th>
                <th className="px-5 py-3 font-semibold">Description</th>
                <th className="px-5 py-3 text-right font-semibold">Debit</th>
                <th className="px-5 py-3 text-right font-semibold">Credit</th>
              </tr>
            </thead>
            <tbody>
              {(data.lines ?? []).map((line) => {
                const account = accountById[line.accountId]
                return (
                  <tr
                    key={line.id ?? `${line.accountId}-${line.sortOrder}`}
                    className="border-t border-slate-100 text-[0.875rem]"
                  >
                    <td className="px-5 py-3">
                      <span className="font-mono text-[0.75rem] text-slate-500">{account?.accountCode ?? '—'}</span>{' '}
                      <span className="font-medium">{account?.accountName ?? line.accountId}</span>
                    </td>
                    <td className="px-5 py-3 text-slate-600">{line.description ?? '—'}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{money(line.debit)}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{money(line.credit)}</td>
                  </tr>
                )
              })}
            </tbody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}

function Meta({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-[0.7rem] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <div className="mt-1 text-sm text-slate-800">{children}</div>
    </div>
  )
}
