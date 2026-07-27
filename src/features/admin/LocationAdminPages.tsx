import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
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
import { cashDrawerApi, storeApi, terminalApi } from '@/services/api'
import type { CashDrawer, CashDrawerRequest, AdminTerminal, AdminTerminalRequest } from '@/types/api'
import { useAuth } from '@/features/auth/auth'

export function TerminalsPage() {
  const queryClient = useQueryClient()
  const { canManageOrganization, canManageRetailStores } = useAuth()
  const canWrite = canManageOrganization() || canManageRetailStores()
  const stores = useQuery({ queryKey: ['stores'], queryFn: () => storeApi.list() })
  const terminals = useQuery({ queryKey: ['terminals'], queryFn: () => terminalApi.list() })
  const [storeFilter, setStoreFilter] = useState('')
  const filtered = storeFilter ? terminals.data?.filter((t) => t.storeId === storeFilter) : terminals.data

  const [open, setOpen] = useState(false)
  const [form, setForm] = useState<AdminTerminalRequest>({
    storeId: '',
    code: '',
    name: '',
    deviceId: '',
    status: 'ACTIVE',
  })

  const showForm = () => {
    setForm({
      storeId: storeFilter || stores.data?.[0]?.id || '',
      code: '',
      name: '',
      deviceId: '',
      status: 'ACTIVE',
    })
    setOpen(true)
  }

  const save = async () => {
    try {
      await terminalApi.create(form)
      toast.success('Terminal created')
      setOpen(false)
      void queryClient.invalidateQueries({ queryKey: ['terminals'] })
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    }
  }

  return (
    <ListPageShell
      header={
        <PageHeader
          title="POS Terminals"
          subtitle="Selling terminals linked to stores."
          actions={
            canWrite ? (
              <Button onClick={showForm}>
                <Plus className="mr-2 size-4" /> Add terminal
              </Button>
            ) : undefined
          }
        />
      }
    >
      <ListTablePanel
        toolbar={
          <Select value={storeFilter || '__all'} onValueChange={(v) => setStoreFilter(v === '__all' ? '' : v)}>
            <SelectTrigger className="w-56">
              {storeFilter ? stores.data?.find((s) => s.id === storeFilter)?.name : 'All stores'}
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all">All stores</SelectItem>
              {(stores.data ?? []).map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      >
        {terminals.isLoading ? (
          <ListPanelMessage>
            <p className="text-sm text-slate-500">Loading terminals…</p>
          </ListPanelMessage>
        ) : !filtered?.length ? (
          <ListPanelMessage>
            <p className="text-sm text-slate-500">No terminals found.</p>
          </ListPanelMessage>
        ) : (
          <Table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>Store</th>
                <th>Device ID</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((t: AdminTerminal) => (
                <tr key={t.id}>
                  <td className="font-mono text-sm">{t.code}</td>
                  <td>{t.name}</td>
                  <td>{stores.data?.find((s) => s.id === t.storeId)?.name ?? '—'}</td>
                  <td>{t.deviceId ?? '—'}</td>
                  <td>
                    <Badge variant={t.status === 'ACTIVE' ? 'default' : 'outline'}>{t.status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </ListTablePanel>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>New terminal</DialogTitle>
          <div className="grid gap-3 py-2">
            <div>
              <Label>Store</Label>
              <Select value={form.storeId} onValueChange={(v) => setForm({ ...form, storeId: v })}>
                <SelectTrigger>
                  {stores.data?.find((s) => s.id === form.storeId)?.name ?? 'Select store'}
                </SelectTrigger>
                <SelectContent>
                  {(stores.data ?? []).map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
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
              <Label>Device ID</Label>
              <Input value={form.deviceId ?? ''} onChange={(e) => setForm({ ...form, deviceId: e.target.value })} />
            </div>
            <Button onClick={() => void save()}>Create</Button>
          </div>
        </DialogContent>
      </Dialog>
    </ListPageShell>
  )
}

export function CashDrawersPage() {
  const queryClient = useQueryClient()
  const { canManageOrganization, canManageRetailStores } = useAuth()
  const canWrite = canManageOrganization() || canManageRetailStores()
  const terminals = useQuery({ queryKey: ['terminals'], queryFn: () => terminalApi.list() })
  const drawers = useQuery({ queryKey: ['cash-drawers'], queryFn: () => cashDrawerApi.list() })
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState<CashDrawerRequest>({
    terminalId: '',
    drawerCode: 'DRAWER-1',
    drawerName: 'Main Drawer',
    status: 'ACTIVE',
  })

  const save = async () => {
    try {
      await cashDrawerApi.create(form)
      toast.success('Cash drawer created')
      setOpen(false)
      void queryClient.invalidateQueries({ queryKey: ['cash-drawers'] })
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    }
  }

  return (
    <ListPageShell
      header={
        <PageHeader
          title="Cash Drawers"
          subtitle="Physical cash drawers per POS terminal."
          actions={
            canWrite ? (
              <Button
                onClick={() => {
                  setForm({
                    terminalId: terminals.data?.[0]?.id ?? '',
                    drawerCode: 'DRAWER-1',
                    drawerName: 'Main Drawer',
                    status: 'ACTIVE',
                  })
                  setOpen(true)
                }}
              >
                <Plus className="mr-2 size-4" /> Add drawer
              </Button>
            ) : undefined
          }
        />
      }
    >
      <ListTablePanel>
        {drawers.isLoading ? (
          <ListPanelMessage>
            <p className="text-sm text-slate-500">Loading cash drawers…</p>
          </ListPanelMessage>
        ) : !drawers.data?.length ? (
          <ListPanelMessage>
            <p className="text-sm text-slate-500">No cash drawers configured.</p>
          </ListPanelMessage>
        ) : (
          <Table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>Terminal</th>
                <th>Shift</th>
                <th>Opening float</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {drawers.data.map((d: CashDrawer) => (
                <tr key={d.id}>
                  <td className="font-mono text-sm">{d.drawerCode}</td>
                  <td>{d.drawerName}</td>
                  <td>{terminals.data?.find((t) => t.id === d.terminalId)?.name ?? '—'}</td>
                  <td>{d.shiftStatus ?? '—'}</td>
                  <td>{d.openingBalance != null ? d.openingBalance.toFixed(2) : '—'}</td>
                  <td>
                    <Badge variant={d.status === 'ACTIVE' ? 'default' : 'outline'}>{d.status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </ListTablePanel>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>New cash drawer</DialogTitle>
          <div className="grid gap-3 py-2">
            <div>
              <Label>Terminal</Label>
              <Select value={form.terminalId} onValueChange={(v) => setForm({ ...form, terminalId: v })}>
                <SelectTrigger>
                  {terminals.data?.find((t) => t.id === form.terminalId)?.name ?? 'Select terminal'}
                </SelectTrigger>
                <SelectContent>
                  {(terminals.data ?? []).map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Code</Label>
                <Input
                  value={form.drawerCode}
                  onChange={(e) => setForm({ ...form, drawerCode: e.target.value })}
                />
              </div>
              <div>
                <Label>Name</Label>
                <Input
                  value={form.drawerName}
                  onChange={(e) => setForm({ ...form, drawerName: e.target.value })}
                />
              </div>
            </div>
            <Button onClick={() => void save()}>Create</Button>
          </div>
        </DialogContent>
      </Dialog>
    </ListPageShell>
  )
}
