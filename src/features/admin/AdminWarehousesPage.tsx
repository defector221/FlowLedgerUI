import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { PageHeader, ListPageShell, ListTablePanel, ListPanelMessage } from '@/components/layout/PageChrome'
import { getApiErrorMessage } from '@/lib/api-error'
import { Badge, Button, Select, SelectContent, SelectItem, SelectTrigger, Table } from '@/components/ui'
import { branchApi, storeApi, warehouseApi } from '@/services/api'
import { useState } from 'react'
import type { WarehouseType } from '@/types/api'

const TYPE_LABELS: Record<WarehouseType, string> = {
  CENTRAL: 'Central',
  BRANCH: 'Branch',
  STORE: 'Store',
  TRANSIT: 'Transit',
}

export function AdminWarehousesPage() {
  const [typeFilter, setTypeFilter] = useState<WarehouseType | 'ALL'>('ALL')
  const [branchFilter, setBranchFilter] = useState<string>('')
  const branches = useQuery({ queryKey: ['branches'], queryFn: () => branchApi.list() })
  const warehouses = useQuery({
    queryKey: ['warehouses', 'admin', typeFilter, branchFilter],
    queryFn: () =>
      warehouseApi.listFiltered({
        warehouseType: typeFilter === 'ALL' ? undefined : typeFilter,
        branchId: branchFilter || undefined,
      }),
  })
  const stores = useQuery({ queryKey: ['stores'], queryFn: () => storeApi.list() })

  const storeName = (id: string | null | undefined) =>
    stores.data?.find((s) => s.id === id)?.name ?? '—'
  const branchName = (id: string | null | undefined) =>
    branches.data?.find((b) => b.id === id)?.name ?? '—'

  return (
    <ListPageShell
      header={
        <PageHeader
          title="Warehouses"
          subtitle="Central, branch, store, and transit inventory locations."
          actions={
            <Button asChild variant="outline">
              <Link to="/warehouses/new">Add warehouse</Link>
            </Button>
          }
        />
      }
    >
      <div className="mb-0 flex flex-wrap gap-3 px-1">
        {(['ALL', 'CENTRAL', 'BRANCH', 'STORE', 'TRANSIT'] as const).map((t) => (
          <Button
            key={t}
            size="sm"
            variant={typeFilter === t ? 'default' : 'outline'}
            onClick={() => setTypeFilter(t)}
          >
            {t === 'ALL' ? 'All' : TYPE_LABELS[t]}
          </Button>
        ))}
        <Select value={branchFilter || '__all'} onValueChange={(v) => setBranchFilter(v === '__all' ? '' : v)}>
          <SelectTrigger className="w-48">
            {branchFilter ? branchName(branchFilter) : 'All branches'}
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
      </div>
      <ListTablePanel>
        {warehouses.isLoading ? (
          <ListPanelMessage>
            <p className="text-sm text-slate-500">Loading warehouses…</p>
          </ListPanelMessage>
        ) : warehouses.isError ? (
          <ListPanelMessage>
            <p className="text-sm text-red-600">{getApiErrorMessage(warehouses.error)}</p>
          </ListPanelMessage>
        ) : !warehouses.data?.length ? (
          <ListPanelMessage>
            <p className="text-sm text-slate-500">No warehouses match this filter.</p>
          </ListPanelMessage>
        ) : (
          <Table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>Type</th>
                <th>Branch</th>
                <th>Store</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {warehouses.data.map((w) => (
                <tr key={w.id}>
                  <td className="font-mono text-sm">{w.warehouseCode}</td>
                  <td>{w.warehouseName}</td>
                  <td>
                    <Badge variant="outline">{TYPE_LABELS[w.warehouseType ?? 'CENTRAL']}</Badge>
                  </td>
                  <td>{branchName(w.branchId)}</td>
                  <td>{storeName(w.storeId)}</td>
                  <td>
                    <Badge variant={w.active ? 'default' : 'outline'}>{w.active ? 'Active' : 'Inactive'}</Badge>
                  </td>
                  <td className="text-right">
                    <Button asChild variant="ghost" size="sm">
                      <Link to={`/warehouses/${w.id}/edit`}>Edit</Link>
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </ListTablePanel>
    </ListPageShell>
  )
}
