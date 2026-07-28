import { useQuery } from '@tanstack/react-query'
import { MapPin } from 'lucide-react'
import { toast } from 'sonner'
import { getApiErrorMessage } from '@/lib/api-error'
import { useLocationContext } from '@/features/location/location-context'
import { locationApi } from '@/services/api'
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui'

export { getStoredLocation, type StoredLocation } from '@/features/location/location-context'

export function LocationSwitcher() {
  const { location, branchId, switchBranch, switching } = useLocationContext()
  const accessible = useQuery({ queryKey: ['location', 'accessible'], queryFn: () => locationApi.accessible() })

  const onSwitch = async (value: string) => {
    const nextBranchId = value === '__org' ? null : value
    const branch = accessible.data?.branches.find((b) => b.id === nextBranchId)
    try {
      await switchBranch(nextBranchId, branch?.name ?? null)
      toast.success(nextBranchId ? `Switched to ${branch?.name}` : 'Organization-wide view')
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    }
  }

  if (accessible.isLoading || !accessible.data?.branches.length) return null

  const label =
    location?.branchName ??
    (branchId ? accessible.data.branches.find((b) => b.id === branchId)?.name : 'All branches')

  return (
    <Select value={branchId ?? '__org'} onValueChange={(v) => void onSwitch(v)} disabled={switching}>
      <SelectTrigger className="hidden h-9 w-[11rem] gap-2 border-slate-200 md:flex">
        <MapPin className="size-3.5 shrink-0 text-teal-600" />
        <span className="truncate text-xs">{switching ? 'Switching…' : (label ?? 'All branches')}</span>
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
