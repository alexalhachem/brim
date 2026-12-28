/** The timer stores timestamps, not ticks, so it stays right when iOS pauses the app or it is reopened. */
import { dayOf } from '../data/dates'
import { createStore, db, put } from '../data/store'
import type { Settings } from '../data/types'

export type Mode = 'pomodoro' | 'timer' | 'open'
export type Phase = 'focus' | 'short' | 'long'

export type Timer = {
  mode: Mode
  phase: Phase
  round: number
  taskId?: string
  /** null counts up with no end. */
  lengthMs: number | null
  startedAt: number
  pausedAt?: number
  finished?: boolean
}

const KEY = 'brim.timer'
const hasStorage = typeof localStorage !== 'undefined'

function load(): Timer | null {
  if (!hasStorage) return null
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null')
  } catch {
    return null
  }
}

export const timer = createStore<Timer | null>(load(), (t) => {
  if (!hasStorage) return
  if (t) localStorage.setItem(KEY, JSON.stringify(t))
  else localStorage.removeItem(KEY)
})

const MIN = 60_000

export const elapsed = (t: Timer, now: number) => {
  const ms = Math.max(0, (t.pausedAt ?? now) - t.startedAt)
  return t.lengthMs === null ? ms : Math.min(ms, t.lengthMs)
}

export const isOver = (t: Timer, now: number) => t.lengthMs !== null && elapsed(t, now) >= t.lengthMs

/** What follows a phase in a pomodoro. */
export function nextPhase(t: Pick<Timer, 'phase' | 'round'>, s: Settings): { phase: Phase; round: number; minutes: number } {
  if (t.phase !== 'focus') return { phase: 'focus', round: t.phase === 'long' ? 1 : t.round + 1, minutes: s.focus }
  return t.round >= s.rounds
    ? { phase: 'long', round: t.round, minutes: s.long }
    : { phase: 'short', round: t.round, minutes: s.short }
}

export function start(mode: Mode, minutes: number | null, taskId?: string) {
  timer.set({ mode, phase: 'focus', round: 1, taskId, lengthMs: minutes === null ? null : minutes * MIN, startedAt: Date.now() })
}

export function pause() {
  const t = timer.get()
  if (t && !t.pausedAt && !t.finished) timer.set({ ...t, pausedAt: Date.now() })
}

export function resume() {
  const t = timer.get()
  if (t?.pausedAt) timer.set({ ...t, startedAt: t.startedAt + (Date.now() - t.pausedAt), pausedAt: undefined })
}

function log(t: Timer, now: number) {
  const minutes = Math.round(elapsed(t, now) / MIN)
  if (t.phase === 'focus' && minutes >= 1) put('sessions', { taskId: t.taskId, date: dayOf(new Date(t.startedAt)), minutes })
}

/** Marks a phase as finished exactly once. Returns true the moment it happens. */
export function finishIfOver() {
  const t = timer.get()
  const now = Date.now()
  if (!t || t.finished || t.pausedAt || !isOver(t, now)) return false
  log(t, now)
  timer.set({ ...t, finished: true })
  return true
}

export function advance() {
  const t = timer.get()
  if (!t) return
  const n = nextPhase(t, db.get().settings)
  timer.set({ ...t, phase: n.phase, round: n.round, lengthMs: n.minutes * MIN, startedAt: Date.now(), pausedAt: undefined, finished: false })
}

export function stop() {
  const t = timer.get()
  if (t && !t.finished) log(t, Date.now())
  timer.set(null)
}
