import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { getApiErrorMessage } from '@/lib/api-error'
import { getSession, onAuthSessionChange, setSession } from '@/lib/api-client'
import { locationApi } from '@/services/api'

const LOCATION_KEY = 'flowledger.location'

export type StoredLocation = {
  branchId?: string | null
  storeId?: string | null
  warehouseId?: string | null
  branchName?: string
  storeName?: string
}

function readJwtBranchId(token: string | undefined): string | null {
  if (!token) return null
  try {
    const part = token.split('.')[1]
    if (!part) return null
    const payload = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))) as { branchId?: string }
    return typeof payload.branchId === 'string' && payload.branchId ? payload.branchId : null
  } catch {
    return null
  }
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

function reconcileStoredLocation(): StoredLocation | null {
  const stored = getStoredLocation()
  const jwtBranchId = readJwtBranchId(getSession()?.accessToken)
  if (!jwtBranchId) {
    if (stored?.branchId) storeLocation(null)
    return null
  }
  if (stored?.branchId === jwtBranchId) return stored
  const next: StoredLocation = {
    branchId: jwtBranchId,
    branchName: stored?.branchName,
    storeId: null,
    warehouseId: null,
  }
  storeLocation(next)
  return next
}

type LocationContextValue = {
  location: StoredLocation | null
  branchId: string | null
  switchBranch: (branchId: string | null, branchName?: string | null) => Promise<void>
  switching: boolean
}

const LocationContext = createContext<LocationContextValue | null>(null)

export function LocationProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [location, setLocation] = useState<StoredLocation | null>(() => reconcileStoredLocation())
  const [switching, setSwitching] = useState(false)

  useEffect(() => {
    return onAuthSessionChange(() => {
      setLocation(reconcileStoredLocation())
    })
  }, [])

  // Keep localStorage aligned when auth session changes (login / org switch).
  useEffect(() => {
    const sync = () => setLocation(reconcileStoredLocation())
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  const switchBranch = useCallback(
    async (branchId: string | null, branchName?: string | null) => {
      setSwitching(true)
      try {
        const res = await locationApi.switchContext({ branchId, storeId: null, warehouseId: null })
        const session = getSession()
        if (session) {
          setSession({ ...session, accessToken: res.accessToken })
        }
        const next =
          branchId != null
            ? { branchId, branchName: branchName ?? undefined, storeId: null, warehouseId: null }
            : null
        storeLocation(next)
        setLocation(next)
        await queryClient.cancelQueries()
        await queryClient.resetQueries()
      } catch (error) {
        throw error instanceof Error ? error : new Error(getApiErrorMessage(error))
      } finally {
        setSwitching(false)
      }
    },
    [queryClient],
  )

  const value = useMemo(
    () => ({
      location,
      branchId: location?.branchId ?? null,
      switchBranch,
      switching,
    }),
    [location, switchBranch, switching],
  )

  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>
}

export function useLocationContext() {
  const ctx = useContext(LocationContext)
  if (!ctx) throw new Error('useLocationContext must be used within LocationProvider')
  return ctx
}
