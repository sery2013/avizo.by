let context: AudioContext | null = null

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!context) context = new Ctor()
  return context
}

/** Браузеры разрешают звук только после действия пользователя. */
export function unlockAudio(): void {
  const ctx = getContext()
  if (ctx && ctx.state === 'suspended') void ctx.resume()
}

/**
 * Громкий двукратный сигнал входящего сообщения: пары нот, мастер-гейн
 * и компрессор — звучит плотно и не режет слух на телефоне.
 */
export function playChime(): void {
  const ctx = getContext()
  if (!ctx) return
  if (ctx.state === 'suspended') void ctx.resume()

  const master = ctx.createGain()
  master.gain.value = 1
  const compressor = ctx.createDynamicsCompressor()
  compressor.threshold.value = -20
  compressor.knee.value = 16
  compressor.ratio.value = 8
  compressor.attack.value = 0.003
  compressor.release.value = 0.25
  master.connect(compressor)
  compressor.connect(ctx.destination)

  const start = ctx.currentTime + 0.01
  const notes = [
    { freq: 987.77, at: 0, duration: 0.2 },
    { freq: 1318.51, at: 0.17, duration: 0.26 },
    { freq: 987.77, at: 0.44, duration: 0.18 },
    { freq: 1318.51, at: 0.59, duration: 0.42 },
  ]
  const layers: Array<{ type: OscillatorType; gain: number }> = [
    { type: 'triangle', gain: 0.42 },
    { type: 'sine', gain: 0.3 },
  ]

  for (const note of notes) {
    for (const layer of layers) {
      const oscillator = ctx.createOscillator()
      const gain = ctx.createGain()
      oscillator.type = layer.type
      oscillator.frequency.value = note.freq
      const from = start + note.at
      gain.gain.setValueAtTime(0.0001, from)
      gain.gain.exponentialRampToValueAtTime(layer.gain, from + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.0001, from + note.duration)
      oscillator.connect(gain)
      gain.connect(master)
      oscillator.start(from)
      oscillator.stop(from + note.duration + 0.05)
    }
  }

  window.setTimeout(() => {
    master.disconnect()
    compressor.disconnect()
  }, 1400)
}

/** Короткая вибрация на телефоне вместе со звуком. */
export function vibrateAlert(): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return
  navigator.vibrate([130, 70, 130])
}
