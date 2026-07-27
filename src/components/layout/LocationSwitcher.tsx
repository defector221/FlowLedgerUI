import { useQuery, useQueryClient } from '@tanstack/react-query'
import { MapPin } from 'lucide-react'
import { toast } from 'sonner'
import { getApiErrorMessage } from '@/lib/api-error'
import { getSession, setSession } from '@/lib/api-client'
import { locationApi } from '@/services/api'
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui'

const LOCATION_KEY = 'flowledger.location'

export type StoredLocation = {
  branchId?: string | null
  storeId?: string | null
  warehouseId?: string | null
  branchName?: string
  storeName?: string
}

export function getStoredLocation(): StoredLocation | null {
  try {
    const raw = localStorage.getItem(LOCATION_KEY)
    return raw ? (JSON.parse(raw) as StoredLocation) : null
  } catch {
    return null
  }
}

function storeLocation(loc: StoredLocation | null) {
  if (!loc) localStorage.removeItem(LOCATION_KEY)
  else localStorage.setItem(LOCATION_KEY, JSON.stringify(loc))
}

export function LocationSwitcher() {
  const queryClient = useQueryClient()
  const accessible = useQuery({ queryKey: ['location', 'accessible'], queryFn: () => locationApi.accessible() })
  const stored = getStoredLocation()

  const switchBranch = async (branchId: string | null) => {
    try {
      const branch = accessible.data?.branches.find((b) => b.id === branchId)
      const res = await locationApi.switchContext({ branchId, storeId: null, warehouseId: null })
      const session = getSession()
      if (session) {
        setSession({ ...session, accessToken: res.accessToken })
      }
      storeLocation(
        branchId
          ? { branchId, branchName: branch?.name, storeId: null, warehouseId: null }
          : null,
      )
      await queryClient.invalidateQueries()
      toast.success(branchId ? `Switched to ${branch?.name}` : 'Organization-wide view')
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    }
  }

  if (accessible.isLoading || !accessible.data?.branches.length) return null

  const label =
    stored?.branchName ??
    (stored?.branchId
      ? accessible.data.branches.find((b) => b.id === stored.branchId)?.name
      : 'All branches')

  return (
    <Select
      value={stored?.branchId ?? '__org'}
      onValueChange={(v) => void switchBranch(v === '__org' ? null : v)}
    >
      <SelectTrigger className="hidden h-9 w-[11rem] gap-2 border-slate-200 md:flex">
        <MapPin className="size-3.5 shrink-0 text-teal-600" />
        <span className="truncate text-xs">{label ?? 'All branches'}</span>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="__org">All branches (org-wide)</SelectItem>
        {accessible.data.branches.map((b) => (
          <SelectItem key={b.id} value={b.id}>
            {b.name}
            {b.headOffice ? ' (HO)' : ''}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
