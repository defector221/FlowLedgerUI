import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from './auth'
import { authApi } from '@/services/api'
import { getApiErrorMessage } from '@/lib/api-error'
import { Button, Card, CardContent, Checkbox, Input, Label } from '@/components/ui'

const loginSchema = z.object({
  email: z.email('Enter a valid email'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
})

const registerSchema = z.object({
  organizationName: z.string().min(1, 'Organization name is required'),
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().optional(),
  email: z.email('Enter a valid email'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
})

const iamRegisterSchema = z.object({
  organizationName: z.string().min(1, 'Organization name is required'),
  organizationSlug: z
    .string()
    .min(2, 'Slug must be at least 2 characters')
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers, and hyphens'),
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().optional(),
  email: z.email('Enter a valid email'),
  acceptedTerms: z.boolean().refine((v) => v === true, 'You must accept the terms'),
})

function slugify(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
}

function useIamAvailability(
  type: 'ORGANIZATION_SLUG' | 'EMAIL' | 'USERNAME',
  value: string,
  enabled: boolean,
  minLength = 2,
) {
  const [available, setAvailable] = useState<boolean | null>(null)
  const [checking, setChecking] = useState(false)
  const [checkedVia, setCheckedVia] = useState<string | null>(null)
  const requestId = useRef(0)

  useEffect(() => {
    if (!enabled || !value || value.trim().length < minLength) {
      setAvailable(null)
      setCheckedVia(null)
      setChecking(false)
      return
    }
    const id = ++requestId.current
    setChecking(true)
    const timer = window.setTimeout(() => {
      authApi
        .iamAvailability(type, value.trim())
        .then((result) => {
          if (id !== requestId.current) return
          setAvailable(!!result.available)
          setCheckedVia(result.checkedVia || null)
        })
        .catch(() => {
          if (id !== requestId.current) return
          setAvailable(null)
          setCheckedVia(null)
        })
        .finally(() => {
          if (id === requestId.current) setChecking(false)
        })
    }, 350)
    return () => window.clearTimeout(timer)
  }, [type, value, enabled, minLength])

  return { available, checking, checkedVia }
}

const forgotSchema = z.object({
  email: z.email('Enter a valid email'),
})

const resetSchema = z
  .object({
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string().min(8, 'Confirm your password'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })

function Shell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden p-4">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_50%_at_20%_0%,rgb(20_184_166/0.22),transparent_55%),radial-gradient(ellipse_50%_40%_at_90%_10%,rgb(14_165_233/0.16),transparent_50%),linear-gradient(160deg,#0b1a2b_0%,#10263d_45%,#0f766e_140%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.08]"
        style={{
          backgroundImage:
            'linear-gradient(rgb(255 255 255 / 40%) 1px, transparent 1px), linear-gradient(90deg, rgb(255 255 255 / 40%) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />
      <Card className="relative w-full max-w-md border-white/60 bg-white/95 shadow-[0_24px_80px_rgb(2_6_23/0.35)]">
        <CardContent className="p-8">
          <Link to="/" className="font-display mb-8 block text-2xl font-semibold tracking-tight text-slate-950">
            Sankhya<span className="bg-gradient-to-r from-teal-600 to-cyan-600 bg-clip-text text-transparent"> One</span>
          </Link>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{subtitle}</p>
          {children}
        </CardContent>
      </Card>
    </main>
  )
}

export function LoginPage() {
  const { login, session } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const form = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } })
  const [iamEnabled, setIamEnabled] = useState(false)
  const [iamLoading, setIamLoading] = useState(false)
  const [statusLoaded, setStatusLoaded] = useState(false)

  useEffect(() => {
    const reason = searchParams.get('reason')
    if (reason === 'session_expired') {
      toast.message('Your session expired. Please sign in again.', {
        description: 'Sign in to continue where you left off.',
      })
    }
  }, [searchParams])

  useEffect(() => {
    let cancelled = false
    authApi
      .iamStatus()
      .then((status) => {
        if (!cancelled) setIamEnabled(!!status.enabled)
      })
      .catch(() => {
        if (!cancelled) setIamEnabled(false)
      })
      .finally(() => {
        if (!cancelled) setStatusLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!session?.activeOrganization?.id) return
    const fromQuery = searchParams.get('from')
    const fromState = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname
    navigate(fromQuery || fromState || '/', { replace: true })
  }, [session, navigate, location.state, searchParams])

  const startIamLogin = async () => {
    setIamLoading(true)
    try {
      const { loginUrl } = await authApi.iamLoginUrl()
      window.location.assign(loginUrl)
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Unable to start Sankhya IAM sign-in'))
      setIamLoading(false)
    }
  }

  const submit = form.handleSubmit(async (values) => {
    try {
      await login(values.email, values.password)
      toast.success('Welcome back')
      const fromQuery = searchParams.get('from')
      navigate(fromQuery || location.state?.from?.pathname || '/')
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Unable to sign in. Check your credentials.'))
    }
  })
  return (
    <Shell title="Welcome back" subtitle="Sign in to manage your business">
      {statusLoaded && iamEnabled ? (
        <div className="mt-6 space-y-4">
          <Button className="w-full" size="lg" disabled={iamLoading} onClick={() => void startIamLogin()}>
            {iamLoading ? 'Redirecting…' : 'Sign in with Sankhya IAM'}
          </Button>
          <p className="text-center text-xs text-slate-500">
            Password login is disabled while IAM SSO is enabled.
          </p>
        </div>
      ) : (
        <form className="mt-6 space-y-4" onSubmit={submit}>
          <div className="space-y-1.5">
            <Label>Email address</Label>
            <Input type="email" {...form.register('email')} placeholder="you@company.com" />
            {form.formState.errors.email && (
              <p className="text-xs text-rose-600">{form.formState.errors.email.message}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <div className="flex justify-between">
              <Label>Password</Label>
              <Link
                className="text-xs text-teal-700 hover:underline"
                to={`/forgot-password${form.watch('email') ? `?email=${encodeURIComponent(form.watch('email'))}` : ''}`}
              >
                Forgot password?
              </Link>
            </div>
            <Input type="password" {...form.register('password')} />
            {form.formState.errors.password && (
              <p className="text-xs text-rose-600">{form.formState.errors.password.message}</p>
            )}
          </div>
          <Button className="w-full" size="lg" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? 'Signing in…' : 'Sign in'}
          </Button>
          <p className="text-center text-sm text-slate-500">
            New to Sankhya One?{' '}
            <Link className="text-teal-700 hover:underline" to="/register">
              Create organization
            </Link>
          </p>
        </form>
      )}
    </Shell>
  )
}

export function RegisterPage() {
  const { register, registerWithIam } = useAuth()
  const navigate = useNavigate()
  const [iamEnabled, setIamEnabled] = useState(false)
  const [selfServiceSignupEnabled, setSelfServiceSignupEnabled] = useState(false)
  const [statusLoaded, setStatusLoaded] = useState(false)
  const [pendingSetupMessage, setPendingSetupMessage] = useState<string | null>(null)
  const idempotencyKeyRef = useRef(crypto.randomUUID())
  const form = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { organizationName: '', firstName: '', lastName: '', email: '', password: '' },
  })
  const iamForm = useForm({
    resolver: zodResolver(iamRegisterSchema),
    defaultValues: {
      organizationName: '',
      organizationSlug: '',
      firstName: '',
      lastName: '',
      email: '',
      acceptedTerms: false,
    },
  })

  useEffect(() => {
    let cancelled = false
    authApi
      .iamStatus()
      .then((status) => {
        if (cancelled) return
        setIamEnabled(!!status.enabled)
        setSelfServiceSignupEnabled(!!status.selfServiceSignupEnabled)
      })
      .catch(() => {
        if (!cancelled) {
          setIamEnabled(false)
          setSelfServiceSignupEnabled(false)
        }
      })
      .finally(() => {
        if (!cancelled) setStatusLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const orgName = iamForm.watch('organizationName')
  const organizationSlug = iamForm.watch('organizationSlug')
  const email = iamForm.watch('email')
  const firstName = iamForm.watch('firstName')
  const lastName = iamForm.watch('lastName')
  const username = useMemo(
    () => [firstName, lastName].filter(Boolean).join(' ').trim(),
    [firstName, lastName],
  )
  const availabilityEnabled = iamEnabled && selfServiceSignupEnabled
  const slugAvailability = useIamAvailability('ORGANIZATION_SLUG', organizationSlug ?? '', availabilityEnabled)
  const emailAvailability = useIamAvailability('EMAIL', email ?? '', availabilityEnabled, 5)
  const usernameAvailability = useIamAvailability('USERNAME', username, availabilityEnabled)
  const slugTouched = useMemo(() => iamForm.formState.dirtyFields.organizationSlug, [iamForm.formState.dirtyFields.organizationSlug])

  useEffect(() => {
    if (!iamEnabled || !selfServiceSignupEnabled || slugTouched) return
    iamForm.setValue('organizationSlug', slugify(orgName ?? ''), { shouldValidate: false })
  }, [orgName, iamEnabled, selfServiceSignupEnabled, slugTouched, iamForm])

  const submit = form.handleSubmit(async (values) => {
    try {
      await register(values)
      toast.success('Organization created')
      navigate('/onboarding')
    } catch (error) {
      toast.error(getApiErrorMessage(error))
    }
  })

  const blockedByAvailability =
    slugAvailability.available === false ||
    emailAvailability.available === false ||
    usernameAvailability.available === false ||
    slugAvailability.checking ||
    emailAvailability.checking ||
    usernameAvailability.checking

  const submitIam = iamForm.handleSubmit(async (values) => {
    if (blockedByAvailability) {
      toast.error('Please choose an available slug, email, and display name')
      return
    }
    try {
      const displayName = [values.firstName, values.lastName].filter(Boolean).join(' ').trim()
      const result = await registerWithIam({
        organizationName: values.organizationName,
        organizationSlug: values.organizationSlug,
        email: values.email,
        displayName: displayName || values.email,
        acceptedTerms: values.acceptedTerms,
        idempotencyKey: idempotencyKeyRef.current,
      })
      setPendingSetupMessage(
        result.message ||
          'Check your email to verify and set a password, then sign in with SSO.',
      )
    } catch (error) {
      toast.error(getApiErrorMessage(error))
    }
  })

  if (statusLoaded && iamEnabled && !selfServiceSignupEnabled) {
    return (
      <Shell title="Invite only" subtitle="Sankhya IAM is enabled for this workspace">
        <p className="mt-6 text-sm leading-relaxed text-slate-600">
          New organizations cannot be created from this app. Ask your administrator to invite you, then{' '}
          <Link className="text-teal-700 hover:underline" to="/login">
            sign in with Sankhya IAM
          </Link>
          .
        </p>
      </Shell>
    )
  }

  if (pendingSetupMessage) {
    return (
      <Shell title="Check your email" subtitle="Your workspace signup is pending setup">
        <p className="mt-6 text-sm leading-relaxed text-slate-600">{pendingSetupMessage}</p>
        <div className="mt-6 space-y-3">
          <Button className="w-full" size="lg" asChild>
            <Link to="/login">Continue to sign in</Link>
          </Button>
        </div>
      </Shell>
    )
  }

  if (statusLoaded && iamEnabled && selfServiceSignupEnabled) {
    return (
      <Shell title="Create your organization" subtitle="Sign up with Sankhya IAM — no password here">
        <form className="mt-6 space-y-4" onSubmit={submitIam}>
          <div className="space-y-1.5">
            <Label>Organization name</Label>
            <Input {...iamForm.register('organizationName')} />
          </div>
          <div className="space-y-1.5">
            <Label>Organization slug</Label>
            <Input {...iamForm.register('organizationSlug')} placeholder="acme-corp" />
            {iamForm.formState.errors.organizationSlug && (
              <p className="text-xs text-rose-600">{iamForm.formState.errors.organizationSlug.message}</p>
            )}
            {!iamForm.formState.errors.organizationSlug && slugAvailability.checking && (
              <p className="text-xs text-slate-500">Checking slug…</p>
            )}
            {!iamForm.formState.errors.organizationSlug && slugAvailability.available === true && (
              <p className="text-xs text-teal-700">Slug is available</p>
            )}
            {!iamForm.formState.errors.organizationSlug && slugAvailability.available === false && (
              <p className="text-xs text-rose-600">This slug is already taken</p>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>First name</Label>
              <Input {...iamForm.register('firstName')} />
            </div>
            <div className="space-y-1.5">
              <Label>Last name</Label>
              <Input {...iamForm.register('lastName')} />
            </div>
          </div>
          {username.length >= 2 && usernameAvailability.available === false && (
            <p className="text-xs text-rose-600">This display name is already in use</p>
          )}
          <div className="space-y-1.5">
            <Label>Work email</Label>
            <Input type="email" {...iamForm.register('email')} />
            {emailAvailability.checking && <p className="text-xs text-slate-500">Checking email…</p>}
            {emailAvailability.available === true && (
              <p className="text-xs text-teal-700">Email looks available</p>
            )}
            {emailAvailability.available === false && (
              <p className="text-xs text-rose-600">This email is already registered</p>
            )}
          </div>
          <label className="flex items-start gap-2 text-sm text-slate-600">
            <Checkbox
              checked={iamForm.watch('acceptedTerms')}
              onCheckedChange={(v) => iamForm.setValue('acceptedTerms', v === true, { shouldValidate: true })}
              className="mt-0.5"
            />
            <span>I accept the terms of service</span>
          </label>
          {iamForm.formState.errors.acceptedTerms && (
            <p className="text-xs text-rose-600">{iamForm.formState.errors.acceptedTerms.message}</p>
          )}
          <Button
            className="w-full"
            size="lg"
            disabled={iamForm.formState.isSubmitting || blockedByAvailability}
          >
            {iamForm.formState.isSubmitting ? 'Submitting…' : 'Create organization'}
          </Button>
          <p className="text-center text-sm text-slate-500">
            Already have an account?{' '}
            <Link className="text-teal-700 hover:underline" to="/login">
              Sign in
            </Link>
          </p>
        </form>
      </Shell>
    )
  }

  return (
    <Shell title="Create your organization" subtitle="Start your Sankhya One workspace">
      <form className="mt-6 space-y-4" onSubmit={submit}>
        <div className="space-y-1.5">
          <Label>Organization name</Label>
          <Input {...form.register('organizationName')} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>First name</Label>
            <Input {...form.register('firstName')} />
          </div>
          <div className="space-y-1.5">
            <Label>Last name</Label>
            <Input {...form.register('lastName')} />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label>Work email</Label>
          <Input type="email" {...form.register('email')} />
        </div>
        <div className="space-y-1.5">
          <Label>Password</Label>
          <Input type="password" {...form.register('password')} />
        </div>
        <Button className="w-full" size="lg">
          Create organization
        </Button>
        <p className="text-center text-sm text-slate-500">
          Already have an account?{' '}
          <Link className="text-teal-700 hover:underline" to="/login">
            Sign in
          </Link>
        </p>
      </form>
    </Shell>
  )
}

export function ForgotPasswordPage() {
  const [sent, setSent] = useState(false)
  const [params] = useSearchParams()
  const form = useForm({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: params.get('email') ?? '' },
  })
  const submit = form.handleSubmit(async (values) => {
    try {
      await authApi.forgotPassword(values.email)
      setSent(true)
      toast.success('Check your email for reset instructions')
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Unable to send reset email'))
    }
  })

  if (sent) {
    return (
      <Shell title="Check your email" subtitle="If an account exists for that address, we sent a reset link.">
        <p className="mt-4 text-sm text-slate-600">
          The link expires in one hour. If you do not see the message, check spam or try again.
        </p>
        <div className="mt-6 space-y-3">
          <Button className="w-full" size="lg" variant="outline" onClick={() => setSent(false)}>
            Try another email
          </Button>
          <Link to="/login" className="block text-center text-sm text-teal-700 hover:underline">
            Back to sign in
          </Link>
        </div>
      </Shell>
    )
  }

  return (
    <Shell title="Reset your password" subtitle="Enter the email you use to sign in. We will send a reset link.">
      <form className="mt-6 space-y-4" onSubmit={submit}>
        <div className="space-y-1.5">
          <Label>Email address</Label>
          <Input type="email" autoComplete="email" {...form.register('email')} placeholder="you@company.com" />
          {form.formState.errors.email && (
            <p className="text-xs text-rose-600">{form.formState.errors.email.message}</p>
          )}
        </div>
        <Button className="w-full" size="lg" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? 'Sending…' : 'Send reset link'}
        </Button>
        <Link to="/login" className="block text-center text-sm text-teal-700 hover:underline">
          Back to sign in
        </Link>
      </form>
    </Shell>
  )
}

export function ResetPasswordPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const token = params.get('token')?.trim() ?? ''
  const form = useForm({
    resolver: zodResolver(resetSchema),
    defaultValues: { password: '', confirmPassword: '' },
  })

  if (!token) {
    return (
      <Shell title="Invalid reset link" subtitle="This password reset link is missing or incomplete.">
        <div className="mt-6 space-y-3">
          <Link to="/forgot-password">
            <Button className="w-full" size="lg">
              Request a new link
            </Button>
          </Link>
          <Link to="/login" className="block text-center text-sm text-teal-700 hover:underline">
            Back to sign in
          </Link>
        </div>
      </Shell>
    )
  }

  const submit = form.handleSubmit(async (values) => {
    try {
      await authApi.resetPassword(token, values.password)
      toast.success('Password updated. You can sign in now.')
      navigate('/login')
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Unable to reset password. Request a new link.'))
    }
  })

  return (
    <Shell title="Set a new password" subtitle="Choose a secure password for your account (at least 8 characters).">
      <form className="mt-6 space-y-4" onSubmit={submit}>
        <div className="space-y-1.5">
          <Label>New password</Label>
          <Input type="password" autoComplete="new-password" {...form.register('password')} />
          {form.formState.errors.password && (
            <p className="text-xs text-rose-600">{form.formState.errors.password.message}</p>
          )}
        </div>
        <div className="space-y-1.5">
          <Label>Confirm password</Label>
          <Input type="password" autoComplete="new-password" {...form.register('confirmPassword')} />
          {form.formState.errors.confirmPassword && (
            <p className="text-xs text-rose-600">{form.formState.errors.confirmPassword.message}</p>
          )}
        </div>
        <Button className="w-full" size="lg" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? 'Updating…' : 'Reset password'}
        </Button>
        <Link to="/login" className="block text-center text-sm text-teal-700 hover:underline">
          Back to sign in
        </Link>
      </form>
    </Shell>
  )
}
