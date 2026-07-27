import type { BarcodeProvider } from './BarcodeProvider'

export class KeyboardProvider implements BarcodeProvider {
  readonly source = 'SCANNER' as const
  private input: HTMLInputElement | null = null
  private onChar: ((char: string) => void) | null = null
  private onEnter: (() => void) | null = null
  private boundKeyDown: ((e: KeyboardEvent) => void) | null = null

  attachInput(input: HTMLInputElement): void {
    this.input = input
    if (this.onChar) this.wire(input)
  }

  start(onChar: (char: string) => void, onEnter: () => void): void {
    this.onChar = onChar
    this.onEnter = onEnter
    if (this.input) this.wire(this.input)
  }

  stop(): void {
    if (this.input && this.boundKeyDown) {
      this.input.removeEventListener('keydown', this.boundKeyDown)
    }
    this.boundKeyDown = null
    this.onChar = null
    this.onEnter = null
  }

  focus(): void {
    this.input?.focus()
  }

  private wire(input: HTMLInputElement): void {
    if (this.boundKeyDown) {
      input.removeEventListener('keydown', this.boundKeyDown)
    }
    this.boundKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        this.onEnter?.()
        return
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        this.onChar?.(e.key)
      }
    }
    input.addEventListener('keydown', this.boundKeyDown)
  }
}

export const keyboardProvider = new KeyboardProvider()
