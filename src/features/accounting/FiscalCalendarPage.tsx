import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { accountingApi } from '@/services/api'
import { getApiErrorMessage } from '@/lib/api-error'
import { PageHeader, PageShell } from '@/components/layout/PageChrome'
import { Badge, Button, Card, CardContent, Skeleton } from '@/components/ui'

export function FiscalCalendarPage() {
  const qc = useQueryClient()
  const yearsQuery = useQuery({
    queryKey: ['accounting', 'fiscal-years'],
    queryFn: () => accountingApi.listFiscalYears(),
  })

  const closePeriod = useMutation({
    mutationFn: (periodId: string) => accountingApi.closePeriod(periodId),
    onSuccess: () => {
      toast.success('Period closed')
      void qc.invalidateQueries({ queryKey: ['accounting'] })
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  })

  const lockPeriod = useMutation({
    mutationFn: (periodId: string) => accountingApi.lockPeriod(periodId),
    onSuccess: () => {
      toast.success('Period locked')
      void qc.invalidateQueries({ queryKey: ['accounting'] })
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  })

  const closeYear = useMutation({
    mutationFn: (yearId: string) => accountingApi.closeFiscalYear(yearId),
    onSuccess: () => {
      toast.success('Fiscal year closed')
      void qc.invalidateQueries({ queryKey: ['accounting'] })
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  })

  const years = yearsQuery.data ?? []

  return (
    <PageShell>
      <PageHeader title="Fiscal calendar" subtitle="Open, close, and lock accounting periods for posting control." />
      {yearsQuery.isLoading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <Skeleton key={i} className="h-40 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {years.map((year) => (
            <FiscalYearCard
              key={year.id}
              yearId={year.id}
              name={year.name}
              status={year.status}
              current={year.current}
              onCloseYear={() => closeYear.mutate(year.id)}
              onClosePeriod={(id) => closePeriod.mutate(id)}
              onLockPeriod={(id) => lockPeriod.mutate(id)}
            />
          ))}
          {!years.length ? (
            <Card>
              <CardContent className="p-8 text-center text-sm text-slate-500">
                No fiscal years yet. Initialize accounting from the Accounting dashboard.
              </CardContent>
            </Card>
          ) : null}
        </div>
      )}
    </PageShell>
  )
}

function FiscalYearCard({
  yearId,
  name,
  status,
  current,
  onCloseYear,
  onClosePeriod,
  onLockPeriod,
}: {
  yearId: string
  name: string
  status: string
  current?: boolean
  onCloseYear: () => void
  onClosePeriod: (id: string) => void
  onLockPeriod: (id: string) => void
}) {
  const periodsQuery = useQuery({
    queryKey: ['accounting', 'fiscal-years', yearId, 'periods'],
    queryFn: () => accountingApi.listPeriods(yearId),
  })
  const periods = periodsQuery.data ?? []

  return (
    <Card className="overflow-hidden rounded-xl border-slate-200/90 shadow-[var(--shadow-soft)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-slate-900">{name}</h2>
            <Badge variant={status === 'OPEN' ? 'success' : 'neutral'}>{status}</Badge>
            {current ? <Badge variant="default">Current</Badge> : null}
          </div>
        </div>
        {status === 'OPEN' ? (
          <Button type="button" variant="outline" size="sm" onClick={onCloseYear}>
            Close fiscal year
          </Button>
        ) : null}
      </div>
      <CardContent className="p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-500">
              <th className="px-5 py-3">Period</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {periods.map((period) => (
              <tr key={period.id} className="border-b border-slate-50">
                <td className="px-5 py-3 font-medium text-slate-900">{period.name}</td>
                <td className="px-5 py-3">
                  <Badge
                    variant={period.status === 'OPEN' ? 'success' : period.status === 'LOCKED' ? 'danger' : 'warning'}
                  >
                    {period.status}
                  </Badge>
                </td>
                <td className="px-5 py-3 text-right">
                  {period.status === 'OPEN' ? (
                    <div className="flex justify-end gap-2">
                      <Button type="button" size="sm" variant="outline" onClick={() => onClosePeriod(period.id)}>
                        Close
                      </Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => onLockPeriod(period.id)}>
                        Lock
                      </Button>
                    </div>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  )
}
