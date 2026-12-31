/** The rules that decide what belongs to a day. No UI in here, so all of it can be tested. */
import { addDays, DAY_ENDS_AT, dayOf, daysBetween, daysLabel, firstOn, relativeDay, toMinutes, weekday } from './dates'
import { live } from './store'
import type { ClassSlot, DB, Habit, Rec, Repeat, Task } from './types'

export const MAX_PRIORITIES = 3
const COMING_UP_DAYS = 3
/** An exam without any revision planned shows up this early, while there is still time to spread it. */
const UNPLANNED_EXAM_DAYS = 14
const EVENING = 22 * 60

/** "every Mon, Wed and Fri until 15 Jan" */
export const repeatLabel = (r: Repeat, today: string) =>
  `${r.every ? `every ${r.every} days` : daysLabel(r.days ?? [])}${r.until ? ` until ${relativeDay(r.until, today)}` : ''}`

/**
 * Everything still to do, each with the day it is on.
 * A task on set days shows up on those days only: a missed one waits for its next day instead of piling up.
 * One that has reached its end drops out. A deadline always stays, however late.
 */
export function openTasks(d: DB, today: string): Task[] {
  return live(d.tasks).flatMap((t) => {
    if (t.doneOn) return []
    if (t.due || !t.repeat || !t.plan || t.plan >= today) return [t]
    const plan = t.repeat.days ? firstOn(t.repeat.days, today) : t.plan
    return t.repeat.until && (t.repeat.days ? plan : today) > t.repeat.until ? [] : [{ ...t, plan }]
  })
}

/** Copies of a repeating task share the part before the "~". */
export const seriesOf = (t: Task) => t.id.split('~')[0]

/** The next copy of a repeating task, or nothing after its end. "Problem set 4" becomes "Problem set 5". */
export function nextTime(t: Task, today: string): Task | undefined {
  if (!t.repeat) return
  const { days, every, until } = t.repeat
  const on = t.due ?? t.plan ?? today
  const next = every ? addDays(today, every) : firstOn(days ?? [], addDays(on > today ? on : today, 1))
  if (until && next > until) return
  return {
    ...t,
    id: `${seriesOf(t)}~${next}`,
    title: t.kind === 'homework' ? t.title.replace(/\d+$/, (n) => String(Number(n) + 1)) : t.title,
    due: t.due && next,
    plan: t.due ? t.plan && addDays(t.plan, daysBetween(on, next)) : next,
    star: undefined, doneOn: undefined, deletedAt: null,
  }
}

export const habitDone = (d: DB, habitId: string, date: string) =>
  d.logs.some((l) => l.habitId === habitId && l.date === date && !l.deletedAt)

const habitIsOn = (d: DB, h: Habit, date: string) =>
  habitDone(d, h.id, date) || (h.startedOn <= date && h.days.includes(weekday(date)))

/** One missed day is forgiven. Two scheduled days missed in a row end the run. */
export function habitRun(d: DB, h: Habit, today: string) {
  const done = new Set(live(d.logs).filter((l) => l.habitId === h.id).map((l) => l.date))
  if (!done.size) return 0
  const first = [...done].sort()[0]
  let run = done.has(today) ? 1 : 0
  let misses = 0
  for (let day = addDays(today, -1); day >= first; day = addDays(day, -1)) {
    if (done.has(day)) {
      run++
      misses = 0
    } else if (h.days.includes(weekday(day)) && ++misses === 2) break
  }
  return run
}

/*
 * Flow: how settled the focus of the last weeks is, from 0 to 1. The pace follows research, not taste:
 * attention improved over about two weeks in trials, habits took 66 days on average to settle,
 * one missed day did not matter, and many missed days did, even when spread out.
 * PLAN.md names the studies.
 */
/** Four finished things make a full day. Habits fill at most half of it, so it always takes some real work. */
const FULL_DAY = 4
/** Minutes that count as one thing, focused or estimated. */
const BLOCK = 25
/** Two hours of class take the place of one thing. */
const CLASS_BLOCK = 120
/** What a full day adds of the distance that is left. Two good weeks with a rest day each reach deep flow. */
const RISE = 0.17
/** What a day costs that is only partly full, and what the first, second and further quiet days within a week cost. */
const PARTLY = 0.1
const QUIET = [0.05, 0.09, 0.14]
/** Settled for 95% after 66 days. A settled habit halves every loss. */
const SETTLE = 1 - 0.05 ** (1 / 66)
/** Older days no longer make a difference. */
const FLOW_DAYS = 120

/** Tidying up later does not change the past: something deleted still counts for the days before that. */
const stoodOn = (r: Rec, date: string) => !r.deletedAt || dayOf(new Date(r.deletedAt)) > date

/** Today can only add to flow, because it is not over yet. */
export function flowOn(d: DB, today: string) {
  const work = new Map<string, number>()
  const habits = new Map<string, number>()
  const focused = new Map<string, number>()
  const add = (map: Map<string, number>, key: string, n: number) => map.set(key, (map.get(key) ?? 0) + n)
  for (const s of live(d.sessions)) {
    add(work, s.date, s.minutes / BLOCK)
    if (s.taskId) add(focused, s.taskId, s.minutes)
  }
  // A long task counts for its estimate, minus the focus time that was already counted.
  for (const t of d.tasks) if (t.doneOn && stoodOn(t, t.doneOn)) add(work, t.doneOn, Math.max(1, ((t.minutes ?? 0) - (focused.get(t.id) ?? 0)) / BLOCK))
  for (const l of live(d.logs)) add(habits, l.date, 1)
  const days = new Map(live(d.days).map((x) => [x.id, x]))

  let level = 0
  let settled = 0
  const shares: number[] = []
  const first = [...work.keys(), ...habits.keys()].sort()[0] ?? today
  for (let n = Math.min(FLOW_DAYS, Math.max(0, daysBetween(first, today))); n >= 0; n--) {
    const date = addDays(today, -n)
    const inClass = d.classes.reduce((sum, c) => sum + (c.day === weekday(date) && stoodOn(c, date) ? toMinutes(c.end) - toMinutes(c.start) : 0), 0)
    const things = (work.get(date) ?? 0) + Math.min(FULL_DAY / 2, habits.get(date) ?? 0)
    const share = Math.min(1, things / Math.max(FULL_DAY / 2, FULL_DAY - inClass / CLASS_BLOCK))
    const day = days.get(date)
    // On a rough day, anything at all is enough to hold on to what is there.
    shares.push(day?.minimum && things ? Math.max(0.5, share) : share)
    const quiet = shares.slice(-7).filter((x) => x < 0.5).length
    const free = n === 0 || (day?.minimum && things)
    const loss = free ? 0 : (share < 0.5 ? QUIET[Math.min(quiet, QUIET.length) - 1] : PARTLY * (1 - share)) * (day?.closed ? 0.5 : 1) * (1 - settled / 2)
    level += RISE * share * (1 - level) - loss * level
    settled += SETTLE * (share - settled)
  }
  return {
    level,
    full: shares.slice(-14).filter((x) => x === 1).length,
    finishedToday: (work.get(today) ?? 0) + (habits.get(today) ?? 0),
  }
}

const taskIsOn = (t: Task, today: string) =>
  (t.star === today || (t.plan ? t.plan <= today : !!t.due && t.due <= today))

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
  | { type: 'habit'; habit: Habit }

export function dayPlan(d: DB, today: string, now: Date) {
  const day = d.days.find((x) => x.id === today && !x.deletedAt)
  const open = openTasks(d, today)
  const all = open.filter((t) => taskIsOn(t, today)).sort(byUrgency(today))
  const starred = all.filter((t) => t.star === today)
  const minimum = !!day?.minimum
  // A minimum day keeps only the priorities, or the three most urgent tasks if none were picked.
  const tasks = minimum ? (starred.length ? starred : all.slice(0, MAX_PRIORITIES)) : all
  const doneTasks = live(d.tasks).filter((t) => t.doneOn === today)

  const habitsOn = live(d.habits).filter((h) => habitIsOn(d, h, today))
  const doneHabits = habitsOn.filter((h) => habitDone(d, h.id, today))
  const habits = minimum ? [] : habitsOn.filter((h) => !habitDone(d, h.id, today))

  const classes = classesOn(d, today)
  const clock = now.getHours() * 60 + now.getMinutes()
  // After midnight the day is still "yesterday", and its classes are over.
  const minute = now.getHours() < DAY_ENDS_AT ? 24 * 60 + clock : clock

  const done = doneTasks.length + doneHabits.length
  const left = tasks.length + habits.length
  const level = done + left ? done / (done + left) : 0

  const planned = tasks.reduce((sum, t) => sum + (t.minutes ?? 0), 0)
  const inClass = classes.reduce((sum, c) => {
    const from = Math.max(toMinutes(c.start), minute)
    return sum + Math.max(0, toMinutes(c.end) - from)
  }, 0)
  const free = Math.max(0, EVENING - minute - inClass)

  const comingUp = open
    .filter((t) => !all.includes(t) && t.due && daysBetween(today, t.due) <= (t.kind === 'exam' && !sessionsOf(d, t.id).length ? UNPLANNED_EXAM_DAYS : COMING_UP_DAYS))
    .sort(byUrgency(today))

  const slot = classes.find((c) => toMinutes(c.end) > minute && toMinutes(c.start) - minute <= 20)
  let next: Next | undefined
  if (slot) {
    const running = toMinutes(slot.start) <= minute
    next = { type: 'class', slot, running, minutes: (running ? toMinutes(slot.end) : toMinutes(slot.start)) - minute }
  } else if (tasks[0]) next = { type: 'task', task: tasks[0] }
  else if (habits[0]) next = { type: 'habit', habit: habits[0] }

  return {
    tasks, habits, doneTasks, doneHabits, classes, comingUp, next, done, left, level, minute, minimum,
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

/** What can wait when a day is too full. Least urgent first, never a priority or something that is due. */
export function canWait(d: DB, p: { tasks: Task[]; planned: number; free: number }, today: string) {
  const tomorrow = addDays(today, 1)
  let over = p.planned - p.free
  return [...p.tasks].reverse().filter((t) => {
    const exam = t.examId && d.tasks.find((x) => x.id === t.examId)
    const cannot = t.star === today || (t.due && t.due <= today) || (exam && exam.due && exam.due <= tomorrow)
    if (over <= 0 || !t.minutes || cannot) return false
    over -= t.minutes
    return true
  })
}

/** The course that is being taught now, or was in the last half hour. New homework is most likely for that one. */
export function currentCourse(d: DB, today: string, minute: number) {
  return classesOn(d, today).findLast((c) => toMinutes(c.start) <= minute && minute <= toMinutes(c.end) + 30)?.courseId
}

/** What a day already holds. `from` skips classes that are over, `except` leaves out the task being edited. */
export function dayLoad(d: DB, date: string, from = 0, except?: string) {
  const comesBack = (t: Task) => !t.due && !!t.plan && t.plan < date && !!t.repeat?.days?.includes(weekday(date)) && !(t.repeat.until && t.repeat.until < date)
  const tasks = live(d.tasks).filter((t) => !t.doneOn && t.id !== except && ((t.star ?? t.plan ?? t.due) === date || comesBack(t)))
  return {
    tasks: tasks.length,
    planned: tasks.reduce((sum, t) => sum + (t.minutes ?? 0), 0),
    inClass: classesOn(d, date).reduce((sum, c) => sum + Math.max(0, toMinutes(c.end) - Math.max(from, toMinutes(c.start))), 0),
  }
}

/** The revision sessions of an exam, in the order they are planned. */
export const sessionsOf = (d: DB, examId: string) =>
  live(d.tasks).filter((t) => t.examId === examId).sort((a, b) => (a.plan ?? '').localeCompare(b.plan ?? ''))

/** True for a session planned after `date`. Lists leave it with its exam, so they show only what needs attention. */
export function waitsWithExam(d: DB, t: Task, date: string) {
  if (!t.examId || t.doneOn || !t.plan || t.plan <= date) return false
  return d.tasks.some((x) => x.id === t.examId && x.kind === 'exam' && !x.doneOn && !x.deletedAt)
}

export const LAST_SESSION = 'Go over everything'

/**
 * Spreads sessions over the days before an exam, in order, on the lighter days.
 * Starts tomorrow, or today when the exam is tomorrow. A final session is kept for the day before the exam.
 */
export function spreadDays(d: DB, count: number, today: string, exam: string, keepLast = false) {
  const days: string[] = []
  for (let day = addDays(today, 1); day < exam; day = addDays(day, 1)) days.push(day)
  if (!days.length) days.push(today)
  const load = (day: string) => {
    const { inClass, planned, tasks } = dayLoad(d, day)
    return inClass + (planned || tasks * 30)
  }
  const last = keepLast && days.length > 1 ? days.pop() : undefined
  const n = last ? count - 1 : count
  const dates = Array.from({ length: n }, (_, i) => {
    const from = Math.floor((i * days.length) / n)
    const share = days.slice(from, Math.max(from + 1, Math.floor(((i + 1) * days.length) / n)))
    return share.reduce((best, day) => (load(day) < load(best) ? day : best))
  })
  return last ? [...dates, last] : dates
}

/** One session per topic, and a last one over everything if there is room for it. */
export function planRevision(d: DB, exam: Task, topics: string[], today: string) {
  if (!topics.length || !exam.due) return []
  const review = topics.length > 1 && daysBetween(today, exam.due) > 2 && !sessionsOf(d, exam.id).length
  const titles = review ? [...topics, LAST_SESSION] : topics
  return spreadDays(d, titles.length, today, exam.due, review).map((date, i) => ({ date, title: titles[i] }))
}
