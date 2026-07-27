import { useCallback, useEffect, useRef } from 'react'
import { useBarcodeScannerContextOptional } from '@/lib/barcode'
import { barcodeScannerService } from '@/lib/barcode/BarcodeScannerService'
import { playScanError, playScanSuccess } from '@/lib/barcode/audio/scanSounds'
import { cartApi } from '@/services/api'
import type { AllocationCandidate, CartScanResponse, PosSale } from '@/types/api'

export type PosBatchModalState = {
  barcode: string
  productName: string | null
  variantId?: string | null
  rate: number
  candidates: AllocationCandidate[]
}

type Options = {
  enabled: boolean
  warehouseId?: string
  playSounds?: boolean
  ensureDraft: () => Promise<PosSale>
  onSaleUpdate: (sale: PosSale) => void
  onConflict: (state: PosBatchModalState) => void
  onError: (message: string) => void
  onScanning?: (busy: boolean) => void
}

function applyScanResult(
  scan: CartScanResponse,
  barcode: string,
  opts: Options,
): boolean {
  if (scan.status === 'OUT_OF_STOCK') {
    const msg = scan.reason ?? 'Out of stock'
    playScanError(opts.playSounds ?? true)
    opts.onError(msg)
    return false
  }
  if (scan.status === 'INVALID_PRODUCT') {
    playScanError(opts.playSounds ?? true)
    opts.onError(scan.reason ?? 'Product not found')
    return false
  }
  if (scan.status === 'CONFLICT') {
    playScanError(opts.playSounds ?? true)
    opts.onConflict({
      barcode,
      productName: scan.product?.name ?? barcode,
      variantId: scan.product?.variantId,
      rate: Number(scan.product?.sellingPrice ?? 0),
      candidates: scan.candidates ?? [],
    })
    return false
  }
  if (scan.cart) {
    playScanSuccess(opts.playSounds ?? true)
    opts.onSaleUpdate(scan.cart)
    return true
  }
  playScanError(opts.playSounds ?? true)
  opts.onError('Scan did not update cart')
  return false
}

export function usePosBarcodeScan(options: Options) {
  const scanner = useBarcodeScannerContextOptional()
  const optsRef = useRef(options)
  optsRef.current = options

  const handleBarcode = useCallback(async (barcode: string, source: 'SCANNER' | 'MANUAL' = 'SCANNER') => {
    const opts = optsRef.current
    if (!opts.enabled || !opts.warehouseId) return
    opts.onScanning?.(true)
    try {
      const draft = await opts.ensureDraft()
      const scan = await cartApi.scan({
        barcode,
        quantity: 1,
        warehouseId: opts.warehouseId,
        cartId: draft.id,
        module: 'POS',
        source,
      })
      applyScanResult(scan, barcode, opts)
    } catch (error) {
      playScanError(opts.playSounds ?? true)
      opts.onError(error instanceof Error ? error.message : 'Scan failed')
    } finally {
      opts.onScanning?.(false)
    }
  }, [])

  const confirmBatch = useCallback(
    async (payload: { barcode: string; batchId: string }) => {
      const opts = optsRef.current
      if (!opts.warehouseId) return
      opts.onScanning?.(true)
      try {
        const draft = await opts.ensureDraft()
        const scan = await cartApi.confirmScan({
          barcode: payload.barcode,
          quantity: 1,
          warehouseId: opts.warehouseId,
          batchId: payload.batchId,
          cartId: draft.id,
          module: 'POS',
        })
        applyScanResult(scan, payload.barcode, opts)
      } catch (error) {
        playScanError(opts.playSounds ?? true)
        opts.onError(error instanceof Error ? error.message : 'Confirm failed')
      } finally {
        opts.onScanning?.(false)
      }
    },
    [],
  )

  useEffect(() => {
    if (!options.enabled) {
      scanner?.disable()
      return () => scanner?.enable()
    }
    scanner?.enable()
    const unsub = barcodeScannerService.subscribe((event) => {
      void handleBarcode(event.barcode, event.source === 'MANUAL' ? 'MANUAL' : 'SCANNER')
    })
    return () => {
      unsub()
      scanner?.enable()
    }
  }, [options.enabled, handleBarcode, scanner])

  return { handleBarcode, confirmBatch }
}
