import { Link } from 'react-router-dom'
import { BookOpen, Keyboard, LifeBuoy, Mail, MessageCircle, Search, Shield, Sparkles } from 'lucide-react'
import { PageHeader, PageShell } from '@/components/layout/PageChrome'
import { Button, Card, CardContent, CardHeader } from '@/components/ui'

const shortcut = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K'

export function HelpPage() {
  return (
    <PageShell className="mx-auto max-w-4xl">
      <PageHeader
        title="Help & support"
        subtitle="Find answers, shortcuts, and ways to get assistance with Sankhya One."
      />

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="border-slate-200/90 shadow-[var(--shadow-soft)]">
          <CardHeader className="border-b border-slate-100 p-5 pb-4">
            <div className="flex items-center gap-2 text-teal-700">
              <Keyboard className="size-4" />
              <p className="text-[11px] font-semibold uppercase tracking-wide">Shortcuts</p>
            </div>
            <h2 className="font-[family-name:var(--font-display)] text-base font-semibold text-slate-900">
              Move faster in the app
            </h2>
          </CardHeader>
          <CardContent className="space-y-3 p-5 text-sm text-slate-600">
            <ShortcutRow keys={shortcut} label="Open global search" />
            <ShortcutRow keys="Esc" label="Close dialogs and drawers" />
            <p className="pt-1 text-xs text-slate-500">
              Use search to jump to customers, invoices, products, shipments, and settings without browsing menus.
            </p>
            <Button type="button" variant="outline" size="sm" className="mt-1" asChild>
              <Link to="/">
                <Search className="size-3.5" />
                Go to dashboard
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="border-slate-200/90 shadow-[var(--shadow-soft)]">
          <CardHeader className="border-b border-slate-100 p-5 pb-4">
            <div className="flex items-center gap-2 text-teal-700">
              <LifeBuoy className="size-4" />
              <p className="text-[11px] font-semibold uppercase tracking-wide">Contact</p>
            </div>
            <h2 className="font-[family-name:var(--font-display)] text-base font-semibold text-slate-900">
              Need help from our team?
            </h2>
          </CardHeader>
          <CardContent className="space-y-3 p-5">
            <p className="text-sm text-slate-600">
              Reach ValiantX support for onboarding, billing, access issues, or product questions.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" asChild>
                <a href="mailto:support@valiantxgroup.com?subject=Sankhya%20One%20help">
                  <Mail className="size-3.5" />
                  Email support
                </a>
              </Button>
              <Button type="button" variant="outline" size="sm" asChild>
                <a href="https://flowledger.valiantxgroup.com" target="_blank" rel="noreferrer">
                  <BookOpen className="size-3.5" />
                  Product home
                </a>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-slate-200/90 shadow-[var(--shadow-soft)]">
        <CardHeader className="border-b border-slate-100 p-5 pb-4">
          <div className="flex items-center gap-2 text-teal-700">
            <BookOpen className="size-4" />
            <p className="text-[11px] font-semibold uppercase tracking-wide">Guides</p>
          </div>
          <h2 className="font-[family-name:var(--font-display)] text-base font-semibold text-slate-900">
            Common places to start
          </h2>
        </CardHeader>
        <CardContent className="grid gap-3 p-5 sm:grid-cols-2">
          <HelpLink
            to="/settings/profile"
            icon={MessageCircle}
            title="Profile & password"
            description="Update your account details and security settings."
          />
          <HelpLink
            to="/audit"
            icon={Shield}
            title="Activity Center"
            description="Review organization changes, security events, and audit history."
          />
          <HelpLink
            to="/settings/organization"
            icon={LifeBuoy}
            title="Organization settings"
            description="Company profile, GSTIN, branding, and workspace preferences."
          />
          <HelpLink
            to="/ai/chat"
            icon={Sparkles}
            title="Ask Sankhya AI"
            description="Get guided answers about invoices, inventory, and workflows."
          />
        </CardContent>
      </Card>
    </PageShell>
  )
}

function ShortcutRow({ keys, label }: { keys: string; label: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2">
      <span>{label}</span>
      <kbd className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
        {keys}
      </kbd>
    </div>
  )
}

function HelpLink({
  to,
  icon: Icon,
  title,
  description,
}: {
  to: string
  icon: typeof BookOpen
  title: string
  description: string
}) {
  return (
    <Link
      to={to}
      className="flex gap-3 rounded-xl border border-slate-200 bg-white p-4 transition hover:border-teal-200 hover:bg-teal-50/40"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-teal-50 text-teal-700">
        <Icon className="size-4" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-slate-900">{title}</span>
        <span className="mt-0.5 block text-xs text-slate-500">{description}</span>
      </span>
    </Link>
  )
}
