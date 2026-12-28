import { db } from '../data/store'

let ctx: AudioContext | undefined

function note(freq: number, at: number, length: number, volume: number) {
  if (!ctx) return
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.frequency.value = freq
  gain.gain.setValueAtTime(volume, ctx.currentTime + at)
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + length)
  osc.connect(gain).connect(ctx.destination)
  osc.start(ctx.currentTime + at)
  osc.stop(ctx.currentTime + at + length)
}

/** iOS only allows sound after a tap, so this runs when the timer is started. */
export function unlockSound() {
  try {
    ctx ??= new AudioContext()
    void ctx.resume()
  } catch {
    /* No audio on this device. */
  }
}

export function tick() {
  if (!db.get().settings.sound) return
  unlockSound()
  note(520, 0, 0.09, 0.12)
  note(780, 0.05, 0.16, 0.08)
}

export function chime() {
  note(392, 0, 0.9, 0.2)
  note(523, 0.22, 1.1, 0.2)
  note(659, 0.44, 1.6, 0.18)
}
