import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { getApiErrorMessage } from '@/lib/api-error'
import { generateEntityCode } from '@/lib/entity-code'
import {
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
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui'
import { retailApi, userApi } from '@/services/api'
import type { RetailStore } from '@/types/api'

type Props = {
  store: RetailStore | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function StoreSetupDialog({ store, open, onOpenChange }: Props) {
  const queryClient = useQueryClient()
  const storeId = store?.id ?? ''

  const counters = useQuery({
    queryKey: ['retail', 'counters', storeId],
    queryFn: () => retailApi.counters.list(storeId),
    enabled: open && !!storeId,
  })
  const cashiers = useQuery({
    queryKey: ['retail', 'cashiers', storeId],
    queryFn: () => retailApi.cashiers.list(storeId),
    enabled: open && !!storeId,
  })
  const terminals = useQuery({
    queryKey: ['retail', 'terminals', storeId],
    queryFn: () => retailApi.terminals.list(storeId),
    enabled: open && !!storeId,
  })
  const users = useQuery({
    queryKey: ['users'],
    queryFn: () => userApi.list(),
    enabled: open,
  })

  const [counterName, setCounterName] = useState('')
  const [counterCode, setCounterCode] = useState('')
  const [cashierUserId, setCashierUserId] = useState('')
  const [cashierName, setCashierName] = useState('')
  const [cashierCode, setCashierCode] = useState('')
  const [terminalName, setTerminalName] = useState('')
  const [terminalCode, setTerminalCode] = useState('')
  const [terminalCounterId, setTerminalCounterId] = useState('')

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ['retail', 'counters', storeId] })
    await queryClient.invalidateQueries({ queryKey: ['retail', 'cashiers', storeId] })
    await queryClient.invalidateQueries({ queryKey: ['retail', 'terminals', storeId] })
  }

  const addCounter = async () => {
    if (!storeId || !counterName.trim()) return toast.error('Counter name is required')
    const code = counterCode.trim() || generateEntityCode(counterName, 'CTR')
    try {
      await retailApi.counters.create({ storeId, code, name: counterName.trim(), status: 'ACTIVE' })
      setCounterName('')
      setCounterCode('')
      await invalidate()
      toast.success('Counter added')
    } catch (error) {
      toast.error(getApiErrorMessage(error))
    }
  }

  const addCashier = async () => {
    if (!storeId || !cashierUserId) return toast.error('Select an organization user')
    if (!cashierName.trim()) return toast.error('Display name is required')
    try {
      await retailApi.cashiers.create({
        storeId,
        userId: cashierUserId,
        displayName: cashierName.trim(),
        employeeCode: cashierCode.trim() || undefined,
        status: 'ACTIVE',
      })
      setCashierUserId('')
      setCashierName('')
      setCashierCode('')
      await invalidate()
      toast.success('Cashier added')
    } catch (error) {
      toast.error(getApiErrorMessage(error))
    }
  }

  const addTerminal = async () => {
    if (!storeId || !terminalName.trim()) return toast.error('Terminal name is required')
    const code = terminalCode.trim() || generateEntityCode(terminalName, 'TRM')
    try {
      await retailApi.terminals.create({
        storeId,
        counterId: terminalCounterId || null,
        code,
        name: terminalName.trim(),
        status: 'ACTIVE',
      })
      setTerminalName('')
      setTerminalCode('')
      setTerminalCounterId('')
      await invalidate()
      toast.success('Terminal added')
    } catch (error) {
      toast.error(getApiErrorMessage(error))
    }
  }

  const userLabel = (id: string) => {
    const user = users.data?.find((u) => u.id === id)
    if (!user) return id
    const name = [user.firstName, user.lastName].filter(Boolean).join(' ')
    return name ? `${name} (${user.email})` : user.email
  }

  if (!store) return null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogTitle>Store setup — {store.name}</DialogTitle>
        <p className="text-sm text-slate-600">
          Add counters and cashiers here before opening a shift on the Shifts page or POS.
        </p>

        <Tabs defaultValue="counters" className="mt-4">
          <TabsList>
            <TabsTrigger value="counters">Counters</TabsTrigger>
            <TabsTrigger value="cashiers">Cashiers</TabsTrigger>
            <TabsTrigger value="terminals">Terminals</TabsTrigger>
          </TabsList>

          <TabsContent value="counters" className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Name</Label>
                <Input
                  placeholder="Counter 1"
                  value={counterName}
                  onChange={(e) => setCounterName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Code</Label>
                <Input placeholder="Auto" value={counterCode} onChange={(e) => setCounterCode(e.target.value)} />
              </div>
            </div>
            <Button size="sm" onClick={() => void addCounter()}>
              <Plus className="size-4" />
              Add counter
            </Button>
            <Table>
              <thead>
                <tr className="border-b text-left text-xs text-slate-500">
                  <th className="pb-2">Code</th>
                  <th className="pb-2">Name</th>
                </tr>
              </thead>
              <tbody>
                {(counters.data ?? []).map((row) => (
                  <tr key={row.id} className="border-b text-sm">
                    <td className="py-2 font-mono">{row.code}</td>
                    <td className="py-2">{row.name}</td>
                  </tr>
                ))}
                {!counters.data?.length ? (
                  <tr>
                    <td colSpan={2} className="py-6 text-center text-sm text-slate-500">
                      No counters yet — add at least one to open a shift.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </Table>
          </TabsContent>

          <TabsContent value="cashiers" className="space-y-4">
            <p className="text-xs text-slate-500">
              Each cashier links to an existing organization user (Settings → Users). One user can be registered once
              per store.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Organization user</Label>
                <Select
                  value={cashierUserId}
                  onValueChange={(userId) => {
                    setCashierUserId(userId)
                    const user = users.data?.find((u) => u.id === userId)
                    if (user && !cashierName.trim()) {
                      setCashierName([user.firstName, user.lastName].filter(Boolean).join(' '))
                    }
                  }}
                >
                  <SelectTrigger>{cashierUserId ? userLabel(cashierUserId) : 'Select user'}</SelectTrigger>
                  <SelectContent>
                    {(users.data ?? [])
                      .filter((u) => u.status === 'ACTIVE')
                      .map((user) => (
                        <SelectItem key={user.id} value={user.id}>
                          {[user.firstName, user.lastName].filter(Boolean).join(' ') || user.email} · {user.email}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Display name</Label>
                <Input value={cashierName} onChange={(e) => setCashierName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Employee code</Label>
                <Input placeholder="Optional" value={cashierCode} onChange={(e) => setCashierCode(e.target.value)} />
              </div>
            </div>
            <Button size="sm" onClick={() => void addCashier()}>
              <Plus className="size-4" />
              Add cashier
            </Button>
            <Table>
              <thead>
                <tr className="border-b text-left text-xs text-slate-500">
                  <th className="pb-2">Name</th>
                  <th className="pb-2">Employee code</th>
                </tr>
              </thead>
              <tbody>
                {(cashiers.data ?? []).map((row) => (
                  <tr key={row.id} className="border-b text-sm">
                    <td className="py-2">{row.displayName}</td>
                    <td className="py-2 font-mono text-slate-600">{row.employeeCode ?? '—'}</td>
                  </tr>
                ))}
                {!cashiers.data?.length ? (
                  <tr>
                    <td colSpan={2} className="py-6 text-center text-sm text-slate-500">
                      No cashiers yet — register at least one user for this store.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </Table>
          </TabsContent>

          <TabsContent value="terminals" className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Name</Label>
                <Input value={terminalName} onChange={(e) => setTerminalName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Code</Label>
                <Input placeholder="Auto" value={terminalCode} onChange={(e) => setTerminalCode(e.target.value)} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Counter (optional)</Label>
                <Select
                  value={terminalCounterId || '__none__'}
                  onValueChange={(value) => setTerminalCounterId(value === '__none__' ? '' : value)}
                >
                  <SelectTrigger>
                    {counters.data?.find((c) => c.id === terminalCounterId)?.name ?? 'None'}
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">None</SelectItem>
                    {(counters.data ?? []).map((counter) => (
                      <SelectItem key={counter.id} value={counter.id}>
                        {counter.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <Button size="sm" onClick={() => void addTerminal()}>
              <Plus className="size-4" />
              Add terminal
            </Button>
            <Table>
              <thead>
                <tr className="border-b text-left text-xs text-slate-500">
                  <th className="pb-2">Code</th>
                  <th className="pb-2">Name</th>
                </tr>
              </thead>
              <tbody>
                {(terminals.data ?? []).map((row) => (
                  <tr key={row.id} className="border-b text-sm">
                    <td className="py-2 font-mono">{row.code}</td>
                    <td className="py-2">{row.name}</td>
                  </tr>
                ))}
                {!terminals.data?.length ? (
                  <tr>
                    <td colSpan={2} className="py-6 text-center text-sm text-slate-500">
                      No terminals (optional for shifts).
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </Table>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
