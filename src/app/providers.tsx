import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import { queryClient } from '@/lib/query-client'
import { AuthProvider } from '@/features/auth/auth'
import { LocationProvider } from '@/features/location/location-context'
import { BarcodeScannerProvider } from '@/lib/barcode'

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <LocationProvider>
          <BarcodeScannerProvider>
            {children}
            <Toaster richColors position="top-right" toastOptions={{ className: '!z-[300]' }} style={{ zIndex: 300 }} />
          </BarcodeScannerProvider>
        </LocationProvider>
      </AuthProvider>
    </QueryClientProvider>
  )
}
