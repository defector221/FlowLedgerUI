import type { BarcodeScanListener, BarcodeScannedEvent } from './types'

export class BarcodeEventBus {
  private listeners = new Set<BarcodeScanListener>()

  subscribe(listener: BarcodeScanListener): () => void {
    this.listeners.add(listener)
    return () => this.unsubscribe(listener)
  }

  unsubscribe(listener: BarcodeScanListener): void {
    this.listeners.delete(listener)
  }

  publish(event: BarcodeScannedEvent): void {
    for (const listener of this.listeners) {
      listener(event)
    }
  }

  listenerCount(): number {
    return this.listeners.size
  }
}

export const barcodeEventBus = new BarcodeEventBus()
