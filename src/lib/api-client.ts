import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios'
import type { LoginResponse, OrganizationAccessResponse, UserResponse } from '@/types/api'
import { unwrapApi } from '@/lib/api-response'

const TOKEN_KEY = 'flowledger.auth'

export type AuthSession = {
  accessToken: string
  refreshToken: string
  user: UserResponse
  activeOrganization: OrganizationAccessResponse
  organizations: OrganizationAccessResponse[]
  authMode?: 'legacy' | 'iam'
}

type SessionListener = (session: AuthSession | null) => void

const sessionListeners = new Set<SessionListener>()

/** Subscribe to session writes (login, refresh, logout, force-clear). */
export function onAuthSessionChange(listener: SessionListener) {
  sessionListeners.add(listener)
  return () => {
    sessionListeners.delete(listener)
  }
}

function notifySessionListeners(session: AuthSession | null) {
  sessionListeners.forEach((listener) => {
    try {
      listener(session)
    } catch {
      // ignore subscriber errors
    }
  })
}

const PUBLIC_AUTH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/invitation',
  '/auth/accept-invitation',
  '/auth/iam/status',
  '/auth/iam/login-url',
  '/auth/iam/claim',
  '/auth/iam/refresh',
  '/auth/iam/logout-url',
  '/public/',
]

const PUBLIC_APP_PATHS = [
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/accept-invite',
  '/auth/iam/complete',
  '/p',
]

function isPublicAuthUrl(url?: string) {
  if (!url) return false
  return PUBLIC_AUTH_PATHS.some((path) => url.includes(path))
}

function isPublicAppPath(pathname: string) {
  return PUBLIC_APP_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`))
}

export const isValidAuthSession = (value: unknown): value is AuthSession => {
  if (!value || typeof value !== 'object') return false
  const session = value as Partial<AuthSession>
  const hasUserOrg =
    !!session.user &&
    typeof session.user.id === 'string' &&
    !!session.activeOrganization &&
    typeof session.activeOrganization.id === 'string' &&
    Array.isArray(session.organizations)
  if (!hasUserOrg) return false
  // IAM BFF session cookie mode — access/refresh tokens are never sent to the browser.
  if (session.authMode === 'iam') return true
  return typeof session.accessToken === 'string' && typeof session.refreshToken === 'string'
}

export const getSession = (): AuthSession | null => {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(TOKEN_KEY) ?? 'null')
    if (!isValidAuthSession(parsed)) {
      if (parsed !== null) localStorage.removeItem(TOKEN_KEY)
      return null
    }
    return parsed
  } catch {
    localStorage.removeItem(TOKEN_KEY)
    return null
  }
}

export const setSession = (session: AuthSession | null) => {
  if (session) localStorage.setItem(TOKEN_KEY, JSON.stringify(session))
  else localStorage.removeItem(TOKEN_KEY)
  notifySessionListeners(session)
}

export const toAuthSession = (payload: LoginResponse, authMode?: 'legacy' | 'iam'): AuthSession => {
  const mode = authMode ?? (payload.accessToken ? 'legacy' : 'iam')
  return {
    accessToken: payload.accessToken || '',
    refreshToken: payload.refreshToken || '',
    user: payload.user,
    activeOrganization: payload.activeOrganization,
    organizations: payload.organizations,
    authMode: mode,
  }
}

let forcingLogout = false

/** Clear session and send the user to login when refresh is impossible/expired. */
export function forceLogoutToLogin(reason: string = 'session_expired') {
  if (forcingLogout) return
  forcingLogout = true
  setSession(null)
  if (typeof window === 'undefined') {
    forcingLogout = false
    return
  }
  const { pathname, search } = window.location
  if (isPublicAppPath(pathname)) {
    forcingLogout = false
    return
  }
  const from = `${pathname}${search}`
  const params = new URLSearchParams()
  if (from && from !== '/') params.set('from', from)
  params.set('reason', reason)
  window.location.assign(`/login?${params.toString()}`)
}

function resolveApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim()
  const tunnelApi = 'https://apiflowledger.valiantxgroup.com/api/v1'
  if (typeof window !== 'undefined') {
    const { protocol, hostname } = window.location
    const onLocalHost = hostname === 'localhost' || hostname === '127.0.0.1'
    const pointsAtLocalApi = !!configured && /localhost|127\.0\.0\.1/i.test(configured)

    // Public HTTPS pages must never call http://localhost (Safari mixed-content block).
    // Cloudflare tunnel: apiflowledger.valiantxgroup.com → localhost:7070
    if (!onLocalHost && (pointsAtLocalApi || !configured)) {
      return tunnelApi
    }
    if (protocol === 'https:' && configured?.startsWith('http://')) {
      return tunnelApi
    }
  }
  return configured || 'http://localhost:7070/api/v1'
}

export const api = axios.create({
  baseURL: resolveApiBaseUrl(),
  withCredentials: true,
})

function readJwtExpSeconds(token: string): number | null {
  try {
    const part = token.split('.')[1]
    if (!part) return null
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/'))
    const payload = JSON.parse(json) as { exp?: number }
    return typeof payload.exp === 'number' ? payload.exp : null
  } catch {
    return null
  }
}

function accessTokenNeedsRefresh(token: string | undefined, skewSeconds = 60): boolean {
  if (!token) return false
  const exp = readJwtExpSeconds(token)
  if (exp == null) return false
  return exp * 1000 <= Date.now() + skewSeconds * 1000
}

let refreshing: Promise<string | null> | null = null

async function refreshAccessToken(): Promise<string | null> {
  const session = getSession()
  if (!session) return null
  try {
    if (session.authMode === 'iam') {
      const response = await axios.post(
        `${api.defaults.baseURL}/auth/iam/refresh`,
        {},
        { headers: { 'Content-Type': 'application/json' }, timeout: 15_000, withCredentials: true },
      )
      const payload = unwrapApi<LoginResponse>(response)
      if (!payload?.user || !payload?.activeOrganization) return null
      const next = toAuthSession(payload, 'iam')
      if (!isValidAuthSession(next)) return null
      setSession(next)
      return 'cookie'
    }
    if (!session.refreshToken) return null
    const response = await axios.post(
      `${api.defaults.baseURL}/auth/refresh`,
      { refreshToken: session.refreshToken },
      { headers: { 'Content-Type': 'application/json' }, timeout: 15_000 },
    )
    const payload = unwrapApi<LoginResponse>(response)
    if (!payload?.accessToken || !payload?.refreshToken || !payload?.user || !payload?.activeOrganization) {
      return null
    }
    const next = toAuthSession(payload, 'legacy')
    if (!isValidAuthSession(next)) return null
    setSession(next)
    return next.accessToken
  } catch {
    return null
  }
}

/** Single-flight refresh shared by request/response interceptors. */
function ensureFreshAccessToken(): Promise<string | null> {
  refreshing ??= refreshAccessToken().finally(() => {
    refreshing = null
  })
  return refreshing
}

api.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  if (isPublicAuthUrl(config.url)) return config

  let session = getSession()
  if (!session) return config

  // IAM mode: credentials/cookie only — never attach Keycloak Bearer from the browser.
  if (session.authMode === 'iam') {
    config.withCredentials = true
    return config
  }

  if (!session.accessToken) return config

  // Proactively refresh before the access token expires to avoid noisy 401s.
  if (accessTokenNeedsRefresh(session.accessToken) && session.refreshToken) {
    const token = await ensureFreshAccessToken()
    if (!token) {
      forceLogoutToLogin('session_expired')
      const err = new Error('Your session has expired. Please sign in again.') as Error & { code?: string }
      err.code = 'ERR_SESSION_EXPIRED'
      return Promise.reject(err)
    }
    session = getSession()
  }

  const access = session?.accessToken
  if (access) config.headers.Authorization = `Bearer ${access}`
  return config
})

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const request = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined
    if (error.response?.status !== 401 || !request) {
      return Promise.reject(error)
    }

    // Don't attempt token refresh for public auth endpoints (wrong password, etc.)
    if (isPublicAuthUrl(request.url)) {
      return Promise.reject(error)
    }

    // Already retried once after refresh
    if (request._retry) {
      forceLogoutToLogin('session_expired')
      return Promise.reject(error)
    }

    if (!getSession()?.authMode && !getSession()?.refreshToken) {
      forceLogoutToLogin('session_expired')
      return Promise.reject(error)
    }

    request._retry = true
    const token = await ensureFreshAccessToken()
    if (!token) {
      forceLogoutToLogin('session_expired')
      return Promise.reject(error)
    }

    if (getSession()?.authMode === 'iam') {
      request.withCredentials = true
      return api(request)
    }

    request.headers.Authorization = `Bearer ${token}`
    return api(request)
  },
)
