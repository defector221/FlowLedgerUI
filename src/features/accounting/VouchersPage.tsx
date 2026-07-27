import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Plus, RefreshCw } from 'lucide-react'
import { voucherApi } from '@/services/api'
import { currency } from '@/lib/utils'
import { ListPageShell, ListPanelMessage, ListTablePanel, PageHeader } from '@/components/layout/PageChrome'
import { ActivityPagination } from '@/features/audit/components/ActivityPagination'
import { Button, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, Table } from '@/components/ui'
import type { VoucherStatus, VoucherType } from '@/types/api'

const VOUCHER_TYPES: VoucherType[] = [
  'JOURNAL',
  'SALES',
  'PURCHASE',
  'RECEIPT',
  'PAYMENT',
  'CONTRA',
  'CREDIT_NOTE',
  'DEBIT_NOTE',
  'EXPENSE',
  'OPENING_BALANCE',
]

const VOUCHER_STATUSES: VoucherStatus[] = ['DRAFT', 'APPROVED', 'POSTED', 'CANCELLED', 'REVERSED']

function money(n?: number | null) {
  return currency(Number(n ?? 0))
}

function statusTone(status: string) {
  if (status === 'POSTED') return 'bg-emerald-50 text-emerald-800'
  if (status === 'APPROVED') return 'bg-sky-50 text-sky-800'
  if (status === 'DRAFT') return 'bg-slate-100 text-slate-700'
  if (status === 'CANCELLED' || status === 'REVERSED') return 'bg-rose-50 text-rose-800'
  return 'bg-slate-100 text-slate-700'
}

export function VouchersPage() {
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(20)
  const [type, setType] = useState<VoucherType | ''>('')
  const [status, setStatus] = useState<VoucherStatus | ''>('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  const params = useMemo(
    () => ({
      page,
      size,
      ...(type ? { type } : {}),
      ...(status ? { status } : {}),
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    }),
    [page, size, type, status, from, to],
  )

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['vouchers', params],
    queryFn: () => voucherApi.list(params),
    placeholderData: (previous) => previous,
  })

  const rows = data?.content ?? []
  const totalElements = data?.totalElements ?? 0
  const totalPages = Math.max(1, data?.totalPages ?? 1)

  const resetFilters = () => {
    setType('')
    setStatus('')
    setFrom('')
    setTo('')
    setPage(0)
  }

  return (
    <ListPageShell
      header={
        <PageHeader
          title="Vouchers"
          subtitle="Create, approve, and post finance vouchers to the general ledger."
          actions={
            <>
              <Button variant="outline" onClick={() => void refetch()} disabled={isFetching}>
                <RefreshCw className={`size-4 ${isFetching ? 'animate-spin' : ''}`} />
                Refresh
              </Button>
              <Button asChild>
                <Link to="/accounting/vouchers/new">
                  <Plus className="size-4" />
                  New voucher
                </Link>
              </Button>
            </>
          }
        />
      }
    >
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
        <div className="min-w-[9rem]">
          <Label>Type</Label>
          <Select
            value={type || undefined}
            onValueChange={(v) => {
              setType((v as VoucherType) || '')
              setPage(0)
            }}
          >
            <SelectTrigger>
              <span className="truncate text-sm">{type || 'All types'}</span>
            </SelectTrigger>
            <SelectContent>
              {VOUCHER_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {t.replaceAll('_', ' ')}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-[9rem]">
          <Label>Status</Label>
          <Select
            value={status || undefined}
            onValueChange={(v) => {
              setStatus((v as VoucherStatus) || '')
              setPage(0)
            }}
          >
            <SelectTrigger>
              <span className="truncate text-sm">{status || 'All statuses'}</span>
            </SelectTrigger>
            <SelectContent>
              {VOUCHER_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>From</Label>
          <Input
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value)
              setPage(0)
            }}
          />
        </div>
        <div>
          <Label>To</Label>
          <Input
            type="date"
            value={to}
            onChange={(e) => {
              setTo(e.target.value)
              setPage(0)
            }}
          />
        </div>
        {(type || status || from || to) && (
          <Button variant="outline" onClick={resetFilters}>
            Clear filters
          </Button>
        )}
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
                <th className="px-5 py-3 font-semibold">Number</th>
                <th className="px-5 py-3 font-semibold">Date</th>
                <th className="px-5 py-3 font-semibold">Type</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 font-semibold">Narration</th>
                <th className="px-5 py-3 text-right font-semibold">Debit</th>
                <th className="px-5 py-3 text-right font-semibold">Credit</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((v) => (
                <tr key={v.id} className="border-t border-slate-100 text-[0.875rem]">
                  <td className="px-5 py-3">
                    <Link className="font-semibold text-teal-700 hover:underline" to={`/accounting/vouchers/${v.id}`}>
                      {v.voucherNumber}
                    </Link>
                  </td>
                  <td className="px-5 py-3 text-slate-600">{v.voucherDate}</td>
                  <td className="px-5 py-3 text-slate-600">{v.voucherType.replaceAll('_', ' ')}</td>
                  <td className="px-5 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-[0.7rem] font-semibold ${statusTone(v.status)}`}>
                      {v.status}
                    </span>
                  </td>
                  <td className="max-w-[16rem] truncate px-5 py-3 text-slate-600">{v.narration ?? '—'}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{money(v.totalDebit)}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{money(v.totalCredit)}</td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-sm text-slate-500">
                    No vouchers found.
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
