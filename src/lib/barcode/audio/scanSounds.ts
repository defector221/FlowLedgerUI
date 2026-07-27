function beep(frequency: number, durationMs: number, volume = 0.15): void {
  try {
    const ctx = new AudioContext()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = frequency
    gain.gain.value = volume
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + durationMs / 1000)
    osc.onended = () => void ctx.close()
  } catch {
    // Audio unavailable
  }
}

export function playScanSuccess(enabled: boolean): void {
  if (!enabled) return
  beep(880, 80)
}

export function playScanError(enabled: boolean): void {
  if (!enabled) return
  beep(220, 140)
}
