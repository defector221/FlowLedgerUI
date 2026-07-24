import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { accountingApi, branchApi, voucherApi } from '@/services/api'
import { getApiErrorMessage } from '@/lib/api-error'
import { currency } from '@/lib/utils'
import { PageHeader } from '@/components/layout/PageChrome'
import {
  Button,
  Card,
  CardContent,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  Textarea,
} from '@/components/ui'
import type { AccountResponse, VoucherLineRequest, VoucherRequest, VoucherType } from '@/types/api'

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

const emptyLine = (): VoucherLineRequest => ({
  accountId: '',
  debit: 0,
  credit: 0,
  description: '',
})

function money(n?: number | null) {
  return currency(Number(n ?? 0))
}

export function VoucherFormPage() {
  const { id = '' } = useParams()
  const isEdit = Boolean(id)
  const navigate = useNavigate()

  const { data: accounts = [] } = useQuery({
    queryKey: ['accounting', 'accounts'],
    queryFn: () => accountingApi.listAccounts() as Promise<AccountResponse[]>,
  })
  const { data: branches = [] } = useQuery({
    queryKey: ['branches'],
    queryFn: () => branchApi.list(),
  })
  const existing = useQuery({
    queryKey: ['vouchers', id],
    queryFn: () => voucherApi.get(id),
    enabled: isEdit,
  })

  const [branchId, setBranchId] = useState('')
  const [voucherType, setVoucherType] = useState<VoucherType>('JOURNAL')
  const [voucherDate, setVoucherDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [narration, setNarration] = useState('')
  const [lines, setLines] = useState<VoucherLineRequest[]>([emptyLine(), emptyLine()])
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    if (!existing.data || hydrated) return
    const v = existing.data
    if (v.status !== 'DRAFT') {
      toast.error('Only draft vouchers can be edited')
      navigate(`/accounting/vouchers/${v.id}`, { replace: true })
      return
    }
    setBranchId(v.branchId ?? '')
    setVoucherType(v.voucherType)
    setVoucherDate(v.voucherDate)
    setNarration(v.narration ?? '')
    setLines(
      (v.lines?.length ? v.lines : [emptyLine(), emptyLine()]).map((l) => ({
        accountId: l.accountId,
        debit: Number(l.debit ?? 0),
        credit: Number(l.credit ?? 0),
        description: l.description ?? '',
        costCenterId: l.costCenterId,
        departmentId: l.departmentId,
        projectId: l.projectId,
        warehouseId: l.warehouseId,
        inventoryReference: l.inventoryReference,
        taxRateId: l.taxRateId,
        taxAmount: l.taxAmount,
        sortOrder: l.sortOrder,
      })),
    )
    setHydrated(true)
  }, [existing.data, hydrated, navigate])

  useEffect(() => {
    if (isEdit || branchId || !branches.length) return
    const def = branches.find((b) => b.defaultBranch) ?? branches[0]
    if (def) setBranchId(def.id)
  }, [branches, branchId, isEdit])

  const totalDebit = lines.reduce((s, l) => s + Number(l.debit || 0), 0)
  const totalCredit = lines.reduce((s, l) => s + Number(l.credit || 0), 0)
  const balanced = Math.abs(totalDebit - totalCredit) < 0.0001 && totalDebit > 0

  const save = useMutation({
    mutationFn: async () => {
      const payload: VoucherRequest = {
        branchId: branchId || null,
        voucherType,
        voucherDate,
        narration: narration || null,
        lines: lines
          .filter((l) => l.accountId && (Number(l.debit) > 0 || Number(l.credit) > 0))
          .map((l, idx) => ({
            ...l,
            debit: Number(l.debit || 0),
            credit: Number(l.credit || 0),
            sortOrder: idx + 1,
          })),
      }
      if (payload.lines.length < 2) throw new Error('Add at least two lines with accounts and amounts')
      if (!balanced) throw new Error('Voucher must be balanced before saving')
      return isEdit ? voucherApi.update(id, payload) : voucherApi.create(payload)
    },
    onSuccess: (created) => {
      toast.success(isEdit ? 'Voucher updated' : 'Draft voucher created')
      navigate(`/accounting/vouchers/${created.id}`)
    },
    onError: (e) => toast.error(getApiErrorMessage(e)),
  })

  if (isEdit && existing.isLoading) {
    return <p className="text-sm text-slate-500">Loading…</p>
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={isEdit ? 'Edit voucher' : 'New voucher'}
        subtitle="Draft a balanced voucher. Posting happens from the detail page after approval."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to={isEdit ? `/accounting/vouchers/${id}` : '/accounting/vouchers'}>Cancel</Link>
            </Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending || !balanced}>
              {save.isPending ? 'Saving…' : 'Save draft'}
            </Button>
          </>
        }
      />

      <Card>
        <CardContent className="grid gap-4 p-5 md:grid-cols-2 xl:grid-cols-4">
          <div>
            <Label>Type</Label>
            <Select value={voucherType} onValueChange={(v) => setVoucherType((v as VoucherType) ?? 'JOURNAL')}>
              <SelectTrigger>
                <span className="truncate text-sm">{voucherType.replaceAll('_', ' ')}</span>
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
          <div>
            <Label>Date</Label>
            <Input type="date" value={voucherDate} onChange={(e) => setVoucherDate(e.target.value)} />
          </div>
          <div>
            <Label>Branch</Label>
            <Select value={branchId || undefined} onValueChange={(v) => setBranchId(v ?? '')}>
              <SelectTrigger>
                <span className="truncate text-sm">
                  {branches.find((b) => b.id === branchId)?.name ?? 'Select branch'}
                </span>
              </SelectTrigger>
              <SelectContent>
                {branches.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.code} · {b.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="md:col-span-2 xl:col-span-4">
            <Label>Narration</Label>
            <Textarea value={narration} onChange={(e) => setNarration(e.target.value)} rows={2} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3 p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-slate-800">Lines</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setLines((prev) => [...prev, emptyLine()])}
            >
              <Plus className="size-4" />
              Add line
            </Button>
          </div>
          {lines.map((line, idx) => (
            <div key={idx} className="grid gap-2 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_7rem_7rem_auto]">
              <Select
                value={line.accountId || undefined}
                onValueChange={(v) =>
                  setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, accountId: v ?? '' } : l)))
                }
              >
                <SelectTrigger>
                  <span className="truncate text-sm">
                    {accounts.find((a) => a.id === line.accountId)?.accountName ?? 'Account'}
                  </span>
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.accountCode} · {a.accountName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                placeholder="Description"
                value={line.description ?? ''}
                onChange={(e) =>
                  setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, description: e.target.value } : l)))
                }
              />
              <Input
                type="number"
                placeholder="Debit"
                value={line.debit ?? 0}
                onChange={(e) =>
                  setLines((prev) =>
                    prev.map((l, i) => (i === idx ? { ...l, debit: Number(e.target.value), credit: 0 } : l)),
                  )
                }
              />
              <Input
                type="number"
                placeholder="Credit"
                value={line.credit ?? 0}
                onChange={(e) =>
                  setLines((prev) =>
                    prev.map((l, i) => (i === idx ? { ...l, credit: Number(e.target.value), debit: 0 } : l)),
                  )
                }
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={lines.length <= 2}
                onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-sm">
            <p className={balanced ? 'font-medium text-emerald-700' : 'font-medium text-amber-700'}>
              {balanced ? 'Balanced' : 'Out of balance'} · Diff {money(totalDebit - totalCredit)}
            </p>
            <p className="tabular-nums text-slate-700">
              Dr {money(totalDebit)} · Cr {money(totalCredit)}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
