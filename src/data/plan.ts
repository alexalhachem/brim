/** The rules that decide what belongs to a day. No UI in here, so all of it can be tested. */
import { addDays, DAY_ENDS_AT, daysBetween, toMinutes, weekday } from './dates'
import { live } from './store'
import type { ClassSlot, DB, Routine, Task } from './types'

export const MAX_PRIORITIES = 3
const COMING_UP_DAYS = 3
const EVENING = 22 * 60

const isDone = (d: DB, routineId: string, date: string) =>
  d.logs.some((l) => l.routineId === routineId && l.date === date && !l.deletedAt)

export const routineDone = isDone

export function lastDone(d: DB, routineId: string) {
  return live(d.logs)
    .filter((l) => l.routineId === routineId)
    .reduce<string | undefined>((max, l) => (!max || l.date > max ? l.date : max), undefined)
}

/** Days until a chore is due. Zero or less means now. */
export function choreDueIn(d: DB, r: Routine, today: string) {
  const last = lastDone(d, r.id)
  return last ? r.every - daysBetween(last, today) : 0
}

function routineIsOn(d: DB, r: Routine, date: string) {
  if (r.startedOn > date) return false
  if (isDone(d, r.id, date)) return true
  return r.type === 'habit' ? r.days.includes(weekday(date)) : choreDueIn(d, r, date) <= 0
}

/** One missed day is forgiven. Two scheduled days missed in a row end the run. */
export function habitRun(d: DB, r: Routine, today: string) {
  const done = new Set(live(d.logs).filter((l) => l.routineId === r.id).map((l) => l.date))
  if (!done.size) return 0
  const first = [...done].sort()[0]
  let run = done.has(today) ? 1 : 0
  let misses = 0
  for (let day = addDays(today, -1); day >= first; day = addDays(day, -1)) {
    if (done.has(day)) {
      run++
      misses = 0
    } else if (r.days.includes(weekday(day)) && ++misses === 2) break
  }
  return run
}

/** Days closed in a row, with the same one-day forgiveness. */
export function closedRun(d: DB, today: string) {
  const closed = new Set(live(d.days).filter((x) => x.closed).map((x) => x.id))
  if (!closed.size) return 0
  const first = [...closed].sort()[0]
  let run = closed.has(today) ? 1 : 0
  let misses = 0
  for (let day = addDays(today, -1); day >= first; day = addDays(day, -1)) {
    if (closed.has(day)) {
      run++
      misses = 0
    } else if (++misses === 2) break
  }
  return run
}

const taskIsOn = (t: Task, today: string) =>
  !t.doneOn && (t.star === today || (t.plan ? t.plan <= today : !!t.due && t.due <= today))

export function byUrgency(today: string) {
  const key = (t: Task) => `${t.star === today ? 0 : 1}${t.due ?? t.plan ?? '9999'}`
  return (a: Task, b: Task) => key(a).localeCompare(key(b))
}

export const classesOn = (d: DB, date: string) =>
  live(d.classes)
    .filter((c) => c.day === weekday(date))
    .sort((a, b) => a.start.localeCompare(b.start))

export type Next =
  | { type: 'class'; slot: ClassSlot; running: boolean; minutes: number }
  | { type: 'task'; task: Task }
  | { type: 'routine'; routine: Routine }

export function dayPlan(d: DB, today: string, now: Date) {
  const day = d.days.find((x) => x.id === today && !x.deletedAt)
  const all = live(d.tasks).filter((t) => taskIsOn(t, today)).sort(byUrgency(today))
  const starred = all.filter((t) => t.star === today)
  const minimum = !!day?.minimum
  // A minimum day keeps only the priorities, or the three most urgent tasks if none were picked.
  const tasks = minimum ? (starred.length ? starred : all.slice(0, MAX_PRIORITIES)) : all
  const doneTasks = live(d.tasks).filter((t) => t.doneOn === today)

  const routinesOn = live(d.routines).filter((r) => routineIsOn(d, r, today))
  const doneRoutines = routinesOn.filter((r) => isDone(d, r.id, today))
  const routines = minimum ? [] : routinesOn.filter((r) => !isDone(d, r.id, today))

  const classes = classesOn(d, today)
  const clock = now.getHours() * 60 + now.getMinutes()
  // After midnight the day is still "yesterday", and its classes are over.
  const minute = now.getHours() < DAY_ENDS_AT ? 24 * 60 + clock : clock

  const done = doneTasks.length + doneRoutines.length
  const left = tasks.length + routines.length
  const level = done + left ? done / (done + left) : 0

  const planned = tasks.reduce((sum, t) => sum + (t.minutes ?? 0), 0)
  const inClass = classes.reduce((sum, c) => {
    const from = Math.max(toMinutes(c.start), minute)
    return sum + Math.max(0, toMinutes(c.end) - from)
  }, 0)
  const free = Math.max(0, EVENING - minute - inClass)

  const comingUp = live(d.tasks)
    .filter((t) => !t.doneOn && !all.includes(t) && t.due && daysBetween(today, t.due) <= COMING_UP_DAYS)
    .sort(byUrgency(today))

  const slot = classes.find((c) => toMinutes(c.end) > minute && toMinutes(c.start) - minute <= 20)
  let next: Next | undefined
  if (slot) {
    const running = toMinutes(slot.start) <= minute
    next = { type: 'class', slot, running, minutes: (running ? toMinutes(slot.end) : toMinutes(slot.start)) - minute }
  } else if (tasks[0]) next = { type: 'task', task: tasks[0] }
  else if (routines[0]) next = { type: 'routine', routine: routines[0] }

  return {
    tasks, routines, doneTasks, doneRoutines, classes, comingUp, next, done, left, level, minute, minimum,
    closed: !!day?.closed,
    planned, free, overloaded: planned > free,
    priorities: starred.length + doneTasks.filter((t) => t.star === today).length,
  }
}

export const focusedMinutes = (d: DB, taskId: string) =>
  live(d.sessions).filter((s) => s.taskId === taskId).reduce((sum, s) => sum + s.minutes, 0)

export const focusedOn = (d: DB, date: string) =>
  live(d.sessions).filter((s) => s.date === date).reduce((sum, s) => sum + s.minutes, 0)

/** The next time a course meets, today included if it has not started yet. */
export function nextClass(d: DB, courseId: string, today: string, minute: number) {
  for (let n = 0; n <= 7; n++) {
    const date = addDays(today, n)
    const slot = classesOn(d, date).find((c) => c.courseId === courseId && (n > 0 || toMinutes(c.start) > minute))
    if (slot) return { slot, date }
  }
}
