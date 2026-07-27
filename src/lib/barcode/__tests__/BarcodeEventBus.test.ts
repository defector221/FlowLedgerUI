import { describe, expect, it, vi } from 'vitest'
import { BarcodeEventBus } from '../BarcodeEventBus'

describe('BarcodeEventBus', () => {
  it('notifies subscribers on publish', () => {
    const bus = new BarcodeEventBus()
    const listener = vi.fn()
    bus.subscribe(listener)
    const event = { barcode: '1234567890', timestamp: Date.now(), source: 'SCANNER' as const, rawInput: '1234567890' }
    bus.publish(event)
    expect(listener).toHaveBeenCalledWith(event)
  })

  it('unsubscribe stops notifications', () => {
    const bus = new BarcodeEventBus()
    const listener = vi.fn()
    bus.subscribe(listener)
    bus.unsubscribe(listener)
    bus.publish({ barcode: 'x', timestamp: 1, source: 'MANUAL', rawInput: 'x' })
    expect(listener).not.toHaveBeenCalled()
  })
})
