const SOUND_SRC = `${import.meta.env.BASE_URL}sounds/notification.mp3`
const MIN_GAP_MS = 1200

let context: AudioContext | null = null
let audio: HTMLAudioElement | null = null
let lastPlayed = 0

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!context) context = new Ctor()
  return context
}

function getAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null
  if (!audio) {
    audio = new Audio(SOUND_SRC)
    audio.preload = 'auto'
    audio.volume = 0.9
  }
  return audio
}

/** Браузеры разрешают звук только после действия пользователя. */
export function unlockAudio(): void {
  const ctx = getContext()
  if (ctx && ctx.state === 'suspended') void ctx.resume()

  const element = getAudio()
  if (!element) return
  const muted = element.muted
  element.muted = true
  const started = element.play()
  if (!started) {
    element.muted = muted
    return
  }
  void started
    .then(() => {
      element.pause()
      element.currentTime = 0
    })
    .catch(() => undefined)
    .finally(() => {
      element.muted = muted
    })
}

/**
 * Сигнал входящего события: файл `public/sounds/notification.mp3`.
 * Если браузер ещё не разрешил звук (не было клика по странице),
 * играем короткий резервный тон, чтобы сигнал не потерялся.
 */
export function playChime(): void {
  const now = Date.now()
  if (now - lastPlayed < MIN_GAP_MS) return
  lastPlayed = now

  const element = getAudio()
  if (!element) {
    playTone()
    return
  }
  try {
    element.currentTime = 0
    const started = element.play()
    if (started) started.catch(() => playTone())
  } catch {
    playTone()
  }
}

function playTone(): void {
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
  ]

  for (const note of notes) {
    const oscillator = ctx.createOscillator()
    const gain = ctx.createGain()
    oscillator.type = 'triangle'
    oscillator.frequency.value = note.freq
    const from = start + note.at
    gain.gain.setValueAtTime(0.0001, from)
    gain.gain.exponentialRampToValueAtTime(0.4, from + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, from + note.duration)
    oscillator.connect(gain)
    gain.connect(master)
    oscillator.start(from)
    oscillator.stop(from + note.duration + 0.05)
  }

  window.setTimeout(() => {
    master.disconnect()
    compressor.disconnect()
  }, 900)
}

/** Короткая вибрация на телефоне вместе со звуком. */
export function vibrateAlert(): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return
  navigator.vibrate([130, 70, 130])
}
