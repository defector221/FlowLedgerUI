import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Link } from 'react-router-dom'
import { PageHeader, ListPageShell, ListTablePanel, ListPanelMessage } from '@/components/layout/PageChrome'
import { getApiErrorMessage } from '@/lib/api-error'
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  Table,
} from '@/components/ui'
import { branchApi, storeApi, terminalApi, warehouseApi } from '@/services/api'
import type { AdminStore, AdminStoreRequest } from '@/types/api'
import { useAuth } from '@/features/auth/auth'

const empty: AdminStoreRequest = {
  code: '',
  name: '',
  branchId: '',
  warehouseId: '',
  storeType: 'RETAIL',
  status: 'ACTIVE',
}

export function AdminStoresPage() {
  const queryClient = useQueryClient()
  const { canManageOrganization, canManageRetailStores } = useAuth()
  const canWrite = canManageOrganization() || canManageRetailStores()
  const [branchFilter, setBranchFilter] = useState('')
  const branches = useQuery({ queryKey: ['branches'], queryFn: () => branchApi.list() })
  const stores = useQuery({
    queryKey: ['stores', 'admin', branchFilter],
    queryFn: () => storeApi.list(branchFilter || undefined),
  })
  const warehouses = useQuery({ queryKey: ['warehouses'], queryFn: () => warehouseApi.list() })
  const terminals = useQuery({ queryKey: ['terminals'], queryFn: () => terminalApi.list() })
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<AdminStore | null>(null)
  const [form, setForm] = useState<AdminStoreRequest>(empty)

  const terminalCount = (storeId: string) => terminals.data?.filter((t) => t.storeId === storeId).length ?? 0

  const showForm = (row?: AdminStore) => {
    setEditing(row ?? null)
    setForm(
      row
        ? {
            code: row.code,
            name: row.name,
            branchId: row.branchId ?? '',
            warehouseId: row.warehouseId,
            storeType: row.storeType ?? 'RETAIL',
            phone: row.phone ?? '',
            email: row.email ?? '',
            status: row.status,
          }
        : {
            ...empty,
            branchId: branches.data?.find((b) => b.defaultBranch)?.id ?? branches.data?.[0]?.id ?? '',
            warehouseId: warehouses.data?.find((w) => w.defaultWarehouse)?.id ?? warehouses.data?.[0]?.id ?? '',
          },
    )
    setOpen(true)
  }

  const save = async () => {
    try {
      const payload = { ...form, branchId: form.branchId || undefined }
      if (editing) await storeApi.update(editing.id, payload)
      else await storeApi.create(payload)
      toast.success(editing ? 'Store updated' : 'Store created')
      setOpen(false)
      void queryClient.invalidateQueries({ queryKey: ['stores'] })
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    }
  }

  return (
    <ListPageShell
      header={
        <PageHeader
          title="Stores"
          subtitle="Retail outlets linked to branches and store warehouses."
          actions={
            canWrite ? (
              <Button onClick={() => showForm()}>
                <Plus className="mr-2 size-4" /> Add store
              </Button>
            ) : undefined
          }
        />
      }
    >
      <ListTablePanel
        toolbar={
          <Select value={branchFilter || '__all'} onValueChange={(v) => setBranchFilter(v === '__all' ? '' : v)}>
            <SelectTrigger className="w-56">
              {branchFilter
                ? branches.data?.find((b) => b.id === branchFilter)?.name
                : 'All branches'}
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all">All branches</SelectItem>
              {(branches.data ?? []).map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      >
        {stores.isLoading ? (
          <ListPanelMessage>
            <p className="text-sm text-slate-500">Loading stores…</p>
          </ListPanelMessage>
        ) : !stores.data?.length ? (
          <ListPanelMessage>
            <p className="text-sm text-slate-500">No stores found.</p>
          </ListPanelMessage>
        ) : (
          <Table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>Branch</th>
                <th>Type</th>
                <th>Terminals</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {stores.data.map((s) => (
                <tr key={s.id}>
                  <td className="font-mono text-sm">{s.code}</td>
                  <td>{s.name}</td>
                  <td>{branches.data?.find((b) => b.id === s.branchId)?.name ?? '—'}</td>
                  <td>
                    <Badge variant="outline">{s.storeType ?? 'RETAIL'}</Badge>
                  </td>
                  <td>{terminalCount(s.id)}</td>
                  <td>
                    <Badge variant={s.status === 'ACTIVE' ? 'default' : 'outline'}>{s.status}</Badge>
                  </td>
                  <td className="text-right">
                    {canWrite && (
                      <>
                        <Button variant="ghost" size="sm" onClick={() => showForm(s)}>
                          Edit
                        </Button>
                        <Button asChild variant="ghost" size="sm">
                          <Link to="/retail/stores">Setup</Link>
                        </Button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </ListTablePanel>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>{editing ? 'Edit store' : 'New store'}</DialogTitle>
          <div className="grid gap-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Code</Label>
                <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
              </div>
              <div>
                <Label>Name</Label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
            </div>
            <div>
              <Label>Branch</Label>
              <Select value={form.branchId} onValueChange={(v) => setForm({ ...form, branchId: v })}>
                <SelectTrigger>
                  {branches.data?.find((b) => b.id === form.branchId)?.name ?? 'Select branch'}
                </SelectTrigger>
                <SelectContent>
                  {(branches.data ?? []).map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Warehouse</Label>
              <Select value={form.warehouseId} onValueChange={(v) => setForm({ ...form, warehouseId: v })}>
                <SelectTrigger>
                  {warehouses.data?.find((w) => w.id === form.warehouseId)?.warehouseName ?? 'Select warehouse'}
                </SelectTrigger>
                <SelectContent>
                  {(warehouses.data ?? []).map((w) => (
                    <SelectItem key={w.id} value={w.id}>
                      {w.warehouseName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button onClick={() => void save()}>{editing ? 'Save' : 'Create'}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </ListPageShell>
  )
}
