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
  Table,
} from '@/components/ui'
import { branchApi } from '@/services/api'
import type { Branch, BranchRequest } from '@/types/api'
import { useAuth } from '@/features/auth/auth'

const emptyBranch: BranchRequest = {
  code: '',
  name: '',
  addressLine1: '',
  city: '',
  state: '',
  postalCode: '',
  country: 'IN',
  gstNumber: '',
  pan: '',
  phone: '',
  email: '',
  active: true,
  defaultBranch: false,
  headOffice: false,
}

export function BranchesPage() {
  const queryClient = useQueryClient()
  const { canManageOrganization } = useAuth()
  const canWrite = canManageOrganization()
  const branches = useQuery({ queryKey: ['branches'], queryFn: () => branchApi.list() })
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Branch | null>(null)
  const [form, setForm] = useState<BranchRequest>(emptyBranch)

  const showForm = (row?: Branch) => {
    setEditing(row ?? null)
    setForm(
      row
        ? {
            code: row.code,
            name: row.name,
            addressLine1: row.addressLine1 ?? '',
            city: row.city ?? '',
            state: row.state ?? '',
            postalCode: row.postalCode ?? '',
            country: row.country ?? 'IN',
            gstNumber: row.gstNumber ?? '',
            pan: row.pan ?? '',
            phone: row.phone ?? '',
            email: row.email ?? '',
            active: row.active,
            defaultBranch: row.defaultBranch,
            headOffice: row.headOffice ?? row.defaultBranch,
          }
        : { ...emptyBranch },
    )
    setOpen(true)
  }

  const save = async () => {
    try {
      if (editing) await branchApi.update(editing.id, form)
      else await branchApi.create(form)
      toast.success(editing ? 'Branch updated' : 'Branch created')
      setOpen(false)
      void queryClient.invalidateQueries({ queryKey: ['branches'] })
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    }
  }

  const deactivate = async (id: string) => {
    try {
      await branchApi.deactivate(id)
      toast.success('Branch deactivated')
      void queryClient.invalidateQueries({ queryKey: ['branches'] })
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    }
  }

  return (
    <ListPageShell
      header={
        <PageHeader
          title="Branches"
          subtitle="Administrative and financial units — GST, numbering, and branch-level reporting."
          actions={
            canWrite ? (
              <Button onClick={() => showForm()}>
                <Plus className="mr-2 size-4" /> Add branch
              </Button>
            ) : undefined
          }
        />
      }
    >
      <ListTablePanel>
        {branches.isLoading ? (
          <ListPanelMessage>
            <p className="text-sm text-slate-500">Loading branches…</p>
          </ListPanelMessage>
        ) : branches.isError ? (
          <ListPanelMessage>
            <p className="text-sm text-red-600">{getApiErrorMessage(branches.error)}</p>
          </ListPanelMessage>
        ) : !branches.data?.length ? (
          <ListPanelMessage>
            <p className="text-sm text-slate-500">No branches yet. Create your head office branch to get started.</p>
          </ListPanelMessage>
        ) : (
          <Table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>City</th>
                <th>GST</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {branches.data.map((b) => (
                <tr key={b.id}>
                  <td className="font-mono text-sm">{b.code}</td>
                  <td>
                    {b.name}
                    {(b.headOffice || b.defaultBranch) && (
                      <Badge variant="neutral" className="ml-2">
                        Head office
                      </Badge>
                    )}
                  </td>
                  <td>{b.city ?? '—'}</td>
                  <td>{b.gstNumber ?? '—'}</td>
                  <td>
                    <Badge variant={b.active ? 'default' : 'outline'}>{b.active ? 'Active' : 'Inactive'}</Badge>
                  </td>
                  <td className="text-right">
                    {canWrite && (
                      <>
                        <Button variant="ghost" size="sm" onClick={() => showForm(b)}>
                          Edit
                        </Button>
                        {b.active && !b.defaultBranch && (
                          <Button variant="ghost" size="sm" onClick={() => void deactivate(b.id)}>
                            Deactivate
                          </Button>
                        )}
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
        <DialogContent className="max-w-lg">
          <DialogTitle>{editing ? 'Edit branch' : 'New branch'}</DialogTitle>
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
              <Label>Address</Label>
              <Input
                value={form.addressLine1 ?? ''}
                onChange={(e) => setForm({ ...form, addressLine1: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label>City</Label>
                <Input value={form.city ?? ''} onChange={(e) => setForm({ ...form, city: e.target.value })} />
              </div>
              <div>
                <Label>State</Label>
                <Input value={form.state ?? ''} onChange={(e) => setForm({ ...form, state: e.target.value })} />
              </div>
              <div>
                <Label>Postal</Label>
                <Input
                  value={form.postalCode ?? ''}
                  onChange={(e) => setForm({ ...form, postalCode: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>GST number</Label>
                <Input value={form.gstNumber ?? ''} onChange={(e) => setForm({ ...form, gstNumber: e.target.value })} />
              </div>
              <div>
                <Label>PAN</Label>
                <Input value={form.pan ?? ''} onChange={(e) => setForm({ ...form, pan: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Phone</Label>
                <Input value={form.phone ?? ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div>
                <Label>Email</Label>
                <Input value={form.email ?? ''} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
            </div>
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.headOffice ?? false}
                  onChange={(e) => setForm({ ...form, headOffice: e.target.checked, defaultBranch: e.target.checked })}
                />
                Head office
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.active ?? true}
                  onChange={(e) => setForm({ ...form, active: e.target.checked })}
                />
                Active
              </label>
            </div>
            <Button onClick={() => void save()}>{editing ? 'Save changes' : 'Create branch'}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </ListPageShell>
  )
}
