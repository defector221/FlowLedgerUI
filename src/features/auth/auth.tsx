import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getSession, onAuthSessionChange, setSession, toAuthSession, type AuthSession } from '@/lib/api-client'
import { authApi, organizationApi } from '@/services/api'
import {
  canAccess,
  canAccessModule,
  canManageOrganization,
  canManageRetailShifts,
  canManageRetailStores,
  canManageUsers,
  hasAnyRole,
  hasRole,
} from '@/lib/permissions'
import type { OrganizationAccessResponse, OrganizationResponse, RoleCode } from '@/types/api'

type AuthValue = {
  session: AuthSession | null
  organization: OrganizationResponse | null
  activeOrganization: OrganizationAccessResponse | null
  organizations: OrganizationAccessResponse[]
  isLoading: boolean
  selfServiceSignupEnabled: boolean
  login: (email: string, password: string) => Promise<void>
  register: (payload: {
    organizationName: string
    email: string
    password: string
    firstName: string
    lastName?: string
    phone?: string
  }) => Promise<void>
  registerWithIam: (payload: {
    organizationName: string
    organizationSlug: string
    email: string
    displayName: string
    acceptedTerms: boolean
    captchaToken?: string
    idempotencyKey?: string
  }) => Promise<{ signupId: string; status: string; message: string }>
  logout: () => Promise<void>
  switchOrganization: (organizationId: string) => Promise<void>
  createOrganization: (organizationName: string) => Promise<void>
  refreshOrganization: () => Promise<void>
  hasRole: (role: RoleCode) => boolean
  hasAnyRole: (roles: RoleCode[]) => boolean
  can: (permission: string) => boolean
  canAccessModule: (module: Parameters<typeof canAccessModule>[1]) => boolean
  canManageUsers: () => boolean
  canManageOrganization: () => boolean
  canManageRetailStores: () => boolean
  canManageRetailShifts: () => boolean
  needsOnboarding: boolean
}

const AuthContext = createContext<AuthValue | null>(null)

function applySession(payload: Parameters<typeof toAuthSession>[0], setCurrent: (session: AuthSession) => void, authMode?: 'legacy' | 'iam') {
  const next = toAuthSession(payload, authMode)
  setSession(next)
  setCurrent(next)
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [session, setCurrent] = useState<AuthSession | null>(getSession)
  const [organization, setOrganization] = useState<OrganizationResponse | null>(null)
  const [selfServiceSignupEnabled, setSelfServiceSignupEnabled] = useState(false)

  useEffect(() => {
    return onAuthSessionChange((next) => {
      setCurrent(next)
      if (!next) {
        setOrganization(null)
        void queryClient.cancelQueries()
        queryClient.clear()
      }
    })
  }, [queryClient])

  useEffect(() => {
    let cancelled = false
    authApi
      .iamStatus()
      .then((status) => {
        if (!cancelled) setSelfServiceSignupEnabled(!!status.selfServiceSignupEnabled)
      })
      .catch(() => {
        if (!cancelled) setSelfServiceSignupEnabled(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (session && !session.activeOrganization?.id) {
      setSession(null)
      setCurrent(null)
      setOrganization(null)
    }
  }, [session])

  const orgQuery = useQuery({
    queryKey: ['organization', 'current', session?.activeOrganization?.id],
    queryFn: organizationApi.current,
    enabled: !!session?.activeOrganization?.id,
    retry: false,
  })

  useEffect(() => {
    if (orgQuery.data) setOrganization(orgQuery.data)
    if (!session) setOrganization(null)
  }, [orgQuery.data, session])

  // When IAM session is active, refresh membership list from IAM (not legacy multi-org table).
  useEffect(() => {
    if (!session || session.authMode !== 'iam') return
    let cancelled = false
    authApi
      .iamOrganizations()
      .then((organizations) => {
        if (cancelled || !organizations?.length) return
        const current = getSession()
        if (!current || current.authMode !== 'iam') return
        const active =
          organizations.find((o) => o.id === current.activeOrganization?.id) ??
          current.activeOrganization ??
          organizations[0]
        const next: AuthSession = { ...current, organizations, activeOrganization: active }
        setSession(next)
        setCurrent(next)
      })
      .catch(() => {
        /* keep claim/refresh org list */
      })
    return () => {
      cancelled = true
    }
  }, [session?.authMode, session?.user?.id])

  const clearTenantCache = useCallback(async () => {
    await queryClient.cancelQueries()
    queryClient.clear()
  }, [queryClient])

  const refreshOrganization = useCallback(async () => {
    const organizationId = session?.activeOrganization?.id
    if (!organizationId) return
    const org = await organizationApi.current()
    setOrganization(org)
    // Update cache in place — do not invalidate (that would refetch and double the GET).
    queryClient.setQueryData(['organization', 'current', organizationId], org)
  }, [queryClient, session])

  const login = async (email: string, password: string) => {
    const result = await authApi.login(email, password)
    applySession(result, setCurrent)
  }

  const register = async (payload: {
    organizationName: string
    email: string
    password: string
    firstName: string
    lastName?: string
    phone?: string
  }) => {
    const result = await authApi.register(payload)
    applySession(result, setCurrent)
  }

  const registerWithIam = async (payload: {
    organizationName: string
    organizationSlug: string
    email: string
    displayName: string
    acceptedTerms: boolean
    captchaToken?: string
    idempotencyKey?: string
  }) => {
    if (!selfServiceSignupEnabled) {
      throw new Error('Self-service signup is disabled')
    }
    return authApi.iamSignup(
      {
        email: payload.email,
        displayName: payload.displayName,
        organizationName: payload.organizationName,
        organizationSlug: payload.organizationSlug,
        acceptedTerms: payload.acceptedTerms,
        captchaToken: payload.captchaToken,
      },
      payload.idempotencyKey,
    )
  }

  const switchOrganization = async (organizationId: string) => {
    const result =
      session?.authMode === 'iam'
        ? await authApi.iamSwitchOrganization(organizationId)
        : await authApi.switchOrganization(organizationId)
    await clearTenantCache()
    applySession(result, setCurrent, session?.authMode === 'iam' ? 'iam' : 'legacy')
  }

  const createOrganization = async (organizationName: string) => {
    if (session?.authMode === 'iam' && !selfServiceSignupEnabled) {
      throw new Error('Organization creation is invite-only while Sankhya IAM is enabled')
    }
    const result = await authApi.createOrganization(organizationName)
    await clearTenantCache()
    applySession(result, setCurrent)
  }

  const logout = async () => {
    try {
      if (session?.authMode === 'iam') {
        const { logoutUrl } = await authApi.iamLogoutUrl()
        setSession(null)
        setCurrent(null)
        setOrganization(null)
        await clearTenantCache()
        if (logoutUrl) {
          window.location.assign(logoutUrl)
          return
        }
      } else if (session?.refreshToken) {
        await authApi.logout(session.refreshToken)
      }
    } finally {
      setSession(null)
      setCurrent(null)
      setOrganization(null)
      await clearTenantCache()
    }
  }

  const activeOrganization = session?.activeOrganization ?? null
  const roles = activeOrganization?.roles
  const value = useMemo<AuthValue>(
    () => ({
      session,
      organization,
      activeOrganization,
      organizations: session?.organizations ?? [],
      isLoading: !!session && orgQuery.isLoading,
      selfServiceSignupEnabled,
      login,
      register,
      registerWithIam,
      logout,
      switchOrganization,
      createOrganization,
      refreshOrganization,
      hasRole: (role) => hasRole(roles, role),
      hasAnyRole: (required) => hasAnyRole(roles, required),
      can: (permission) => canAccess(roles, permission),
      canAccessModule: (module) => canAccessModule(roles, module),
      canManageUsers: () => canManageUsers(roles),
      canManageOrganization: () => canManageOrganization(roles),
      canManageRetailStores: () => canManageRetailStores(roles),
      canManageRetailShifts: () => canManageRetailShifts(roles),
      needsOnboarding:
        !!session && !!organization && !organization.onboardingCompleted && hasRole(roles, 'ORGANIZATION_ADMIN'),
    }),
    [
      session,
      organization,
      activeOrganization,
      orgQuery.isLoading,
      roles,
      clearTenantCache,
      refreshOrganization,
      selfServiceSignupEnabled,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const location = useLocation()
  if (!session?.activeOrganization?.id) return <Navigate to="/login" state={{ from: location }} replace />
  return <>{children}</>
}

export function RequireRole({ roles, children }: { roles: RoleCode[]; children: ReactNode }) {
  const { hasAnyRole } = useAuth()
  if (!hasAnyRole(roles)) return <Navigate to="/" replace />
  return <>{children}</>
}

export function OnboardingGuard({ children }: { children: ReactNode }) {
  const { needsOnboarding, isLoading } = useAuth()
  const location = useLocation()
  if (isLoading) return null
  if (needsOnboarding && location.pathname !== '/onboarding') {
    return <Navigate to="/onboarding" replace />
  }
  if (!needsOnboarding && location.pathname === '/onboarding') {
    return <Navigate to="/" replace />
  }
  return <>{children}</>
}
