import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { BarcodeScannerService } from '../BarcodeScannerService'
import { DEFAULT_SCANNER_SETTINGS } from '../defaults'

describe('BarcodeScannerService', () => {
  let service: BarcodeScannerService
  const listener = vi.fn()

  beforeEach(() => {
    service = new BarcodeScannerService()
    service.configure({ ...DEFAULT_SCANNER_SETTINGS, scanTimeout: 20, duplicateDelay: 500 })
    service.start()
    service.enable()
    listener.mockReset()
    service.subscribe(listener)
  })

  afterEach(() => {
    service.stop()
  })

  it('accepts manual submit', () => {
    service.submitManual('12345678')
    expect(listener).toHaveBeenCalledTimes(1)
    expect(listener.mock.calls[0][0].barcode).toBe('12345678')
    expect(listener.mock.calls[0][0].source).toBe('MANUAL')
  })

  it('ignores duplicate scans within duplicateDelay', () => {
    service.submitManual('12345678')
    service.submitManual('12345678')
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('ignores barcodes shorter than minBarcodeLength', () => {
    listener.mockReset()
    service.submitManual('123')
    expect(listener).not.toHaveBeenCalled()
  })

  it('does not publish when disabled', () => {
    listener.mockReset()
    service.disable()
    service.submitManual('12345678')
    expect(listener).not.toHaveBeenCalled()
  })

  it('clears buffer on suspend', () => {
    listener.mockReset()
    service.suspend()
    expect(service.getState()).toBe('SUSPENDED')
    service.submitManual('12345678')
    expect(listener).not.toHaveBeenCalled()
  })
})
