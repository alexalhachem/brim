import { describe, expect, it } from 'vitest'
import { nextPhase } from '../focus/timer'
import { addDays, dayOf, daysLabel, dueLabel, weekday } from './dates'
import { putOff, removeWithUndo, skip, spreadAgain, toggleTask } from './actions'
import { canWait, currentCourse, dayLoad, dayPlan, flowOn, habitRun, LAST_SESSION, nextClass, nextTime, openTasks, planRevision, repeatLabel, sessionsOf, spreadDays, waitsWithExam } from './plan'
import { skyAt } from '../sky/sky'
import { db, defaultSettings, emptyDB, live, readDB } from './store'
import { toasts } from '../ui/ui'
import type { DB, Habit, Repeat, Task } from './types'

const TODAY = '2026-12-28' // a Monday
const at = (h: number, m = 0) => new Date(2026, 11, 28, h, m)
const base = { updatedAt: '' }
const task = (id: string, t: Partial<Task> = {}): Task => ({ ...base, id, title: id, areaId: 'uni', kind: 'task', ...t })
const habit = (h: Partial<Habit> = {}): Habit => ({ ...base, id: 'h', title: 'h', days: [0, 1, 2, 3, 4, 5, 6], startedOn: '2026-01-01', ...h })
const make = (p: Partial<DB>): DB => ({ ...emptyDB(), ...p })
const logs = (id: string, ...ago: number[]) =>
  ago.map((n) => ({ ...base, id: `${id}:${n}`, habitId: id, date: addDays(TODAY, -n) }))

describe('dates', () => {
  it('starts the week on Monday', () => expect(weekday(TODAY)).toBe(0))
  it('keeps 1 am in the evening before', () => {
    expect(dayOf(new Date(2026, 11, 29, 1))).toBe(TODAY)
    expect(dayOf(new Date(2026, 11, 29, 4))).toBe('2026-12-29')
  })
  it('crosses the year', () => expect(addDays('2026-12-31', 1)).toBe('2027-01-01'))
  it('labels late work', () => {
    expect(dueLabel(addDays(TODAY, -2), TODAY)).toBe('2 days late')
    expect(dueLabel(addDays(TODAY, 1), TODAY)).toBe('due tomorrow')
  })
})

describe('what is on today', () => {
  const ids = (d: DB) => dayPlan(d, TODAY, at(10)).tasks.map((t) => t.id)
  it('takes overdue, due and planned tasks, priorities first', () => {
    const d = make({
      tasks: [
        task('due', { due: TODAY }), task('late', { due: addDays(TODAY, -3) }), task('someday'),
        task('future', { due: addDays(TODAY, 2) }), task('star', { star: TODAY }), task('done', { due: TODAY, doneOn: TODAY }),
      ],
    })
    expect(ids(d)).toEqual(['star', 'late', 'due'])
    expect(dayPlan(d, TODAY, at(10)).comingUp.map((t) => t.id)).toEqual(['future'])
    expect(dayPlan(d, TODAY, at(10)).level).toBe(0.25)
  })
  it('leaves today when moved to tomorrow, even if due today, but still shows it is coming', () => {
    const d = make({ tasks: [task('a', { due: TODAY, plan: addDays(TODAY, 1) })] })
    expect(ids(d)).toEqual([])
    expect(dayPlan(d, TODAY, at(10)).comingUp).toHaveLength(1)
  })
  it('cuts a minimum day to the priorities', () => {
    const d = make({
      days: [{ ...base, id: TODAY, minimum: true }],
      tasks: [task('a', { due: TODAY }), task('star', { star: TODAY })],
      habits: [habit()],
    })
    const p = dayPlan(d, TODAY, at(10))
    expect(p.tasks.map((t) => t.id)).toEqual(['star'])
    expect(p.habits).toEqual([])
  })
  it('ignores deleted records', () => expect(ids(make({ tasks: [task('x', { due: TODAY, deletedAt: 'x' })] }))).toEqual([]))
  it('warns when estimates do not fit around classes', () => {
    const d = make({
      tasks: [task('a', { due: TODAY, minutes: 120 })],
      classes: [{ ...base, id: 'c', courseId: 'x', day: 0, start: '19:00', end: '21:00' }],
    })
    expect(dayPlan(d, TODAY, at(12)).overloaded).toBe(false)
    expect(dayPlan(d, TODAY, at(18, 30)).overloaded).toBe(true)
  })
})

describe('what comes next', () => {
  const d = make({
    tasks: [task('a', { due: TODAY })],
    classes: [{ ...base, id: 'c', courseId: 'x', day: 0, start: '10:00', end: '11:00' }],
  })
  it('is the task, until a class is close or running', () => {
    expect(dayPlan(d, TODAY, at(9, 30)).next?.type).toBe('task')
    expect(dayPlan(d, TODAY, at(9, 45)).next).toMatchObject({ type: 'class', running: false, minutes: 15 })
    expect(dayPlan(d, TODAY, at(10, 30)).next).toMatchObject({ type: 'class', running: true, minutes: 30 })
    expect(dayPlan(d, TODAY, at(11)).next?.type).toBe('task')
  })
  it('does not bring classes back after midnight', () =>
    expect(dayPlan(d, TODAY, new Date(2026, 11, 29, 1)).next?.type).toBe('task'))
})

describe('next class', () => {
  const slot = (id: string, day: number, start: string) => ({ ...base, id, courseId: 'x', day, start, end: '23:00' })
  const d = make({ classes: [slot('mon', 0, '10:00'), slot('thu', 3, '13:00')] })
  it('looks past classes that have started, and around the week', () => {
    expect(nextClass(d, 'x', TODAY, 9 * 60)?.slot.id).toBe('mon')
    expect(nextClass(d, 'x', TODAY, 10 * 60)?.slot.id).toBe('thu')
    expect(nextClass(make({ classes: [slot('mon', 0, '10:00')] }), 'x', TODAY, 11 * 60)?.date).toBe(addDays(TODAY, 7))
    expect(nextClass(d, 'other', TODAY, 0)).toBeUndefined()
  })
})

describe('runs', () => {
  const run = (...ago: number[]) => habitRun(make({ logs: logs('h', ...ago) }), habit(), TODAY)
  it('does not punish today before it is over', () => expect(run(1, 2, 3)).toBe(3))
  it('forgives one missed day', () => expect(run(0, 1, 3, 4)).toBe(4))
  it('ends after two in a row', () => expect(run(0, 1, 4, 5)).toBe(2))
  it('skips days a habit is not scheduled', () =>
    expect(habitRun(make({ logs: logs('h', 0, 7, 14) }), habit({ days: [0] }), TODAY)).toBe(3))
})

describe('flow', () => {
  type Past = { tasks?: number; habits?: number; closed?: boolean; minimum?: boolean }
  const X: Past = { tasks: 4 }
  const O: Past = {}
  const REST: Past = { closed: true }
  const times = (n: number, ...days: Past[]) => Array.from({ length: n }, () => days).flat()
  /** One entry per day, oldest first, ending today. */
  const after = (days: Past[], more: Partial<DB> = {}) => {
    const date = (i: number) => addDays(TODAY, i - days.length + 1)
    return make({
      ...more,
      tasks: [...days.flatMap((x, i) => Array.from({ length: x.tasks ?? 0 }, (_, k) => task(`${i}-${k}`, { doneOn: date(i) }))), ...(more.tasks ?? [])],
      logs: days.flatMap((x, i) => Array.from({ length: x.habits ?? 0 }, (_, k) => ({ ...base, id: `${i}-${k}`, habitId: `${k}`, date: date(i) }))),
      days: days.map((x, i) => ({ ...base, id: date(i), closed: x.closed, minimum: x.minimum })),
    })
  }
  const level = (days: Past[], more?: Partial<DB>) => flowOn(after(days, more), TODAY).level
  const GOOD_WEEK = [...times(6, X), REST]
  const [STEADY, STRONG, DEEP] = [0.5, 0.8, 0.9]

  it('takes about two weeks to get deep, a rest day a week included', () => {
    expect(level([])).toBe(0)
    expect(level(times(3, X))).toBeLessThan(STEADY)
    expect(level(times(7, X))).toBeLessThan(STRONG)
    expect(level(times(10, X))).toBeLessThan(DEEP)
    expect(level(times(14, X))).toBeGreaterThan(DEEP)
    const two = times(2, ...GOOD_WEEK)
    expect(level(two)).toBeLessThan(DEEP)
    expect(level([...two, X, X])).toBeGreaterThan(DEEP)
    expect(flowOn(after(two), TODAY).full).toBe(12)
  })
  it('needs real and regular work', () => {
    expect(level(times(90, { habits: 5 }))).toBeLessThan(STRONG)
    expect(level(times(13, X, ...times(6, O)))).toBeLessThan(0.2)
    expect(level(times(45, X, O))).toBeLessThan(STRONG)
    expect(level([{ tasks: 30 }])).toBe(level([X]))
  })
  it('barely notices one quiet day a week, but does notice several, even spread out', () => {
    const three = times(21, X)
    expect(level([...three, O, X])).toBeGreaterThan(DEEP)
    expect(level([...times(14, X), ...times(3, X, O), X])).toBeLessThan(level([...times(14, X), O, ...times(6, X)]) - 0.05)
  })
  it('fades over about two weeks, and more slowly once it is a habit', () => {
    const [weeks, months] = [2, 10].map((n) => (off: number) => level([...times(n, ...GOOD_WEEK), ...times(off, O), O]))
    expect(weeks(7)).toBeGreaterThan(0.3)
    expect(weeks(21)).toBeLessThan(0.1)
    expect(months(7) - weeks(7)).toBeGreaterThan(0.1)
  })
  it('never falls during a day', () => expect(level([...times(9, X), O])).toBe(level(times(9, X))))
  it('costs half as much when the day was closed, and nothing on a rough day with something done', () => {
    const full = level(times(9, X))
    const cost = (x: Past) => full - level([...times(9, X), x, O])
    expect(cost(REST)).toBeCloseTo(cost(O) / 2)
    expect(cost({ tasks: 1, minimum: true })).toBeLessThan(0)
    expect(cost({ minimum: true })).toBe(cost(O))
  })
  it('counts a long task for its length, without counting its focus time twice', () => {
    const essay = (minutes: number) => ({ tasks: [task('essay', { doneOn: TODAY, minutes: 100 })], sessions: minutes ? [{ ...base, id: 's', taskId: 'essay', date: TODAY, minutes }] : [] })
    expect(level([], essay(0))).toBe(level([X]))
    expect(level([], essay(50))).toBe(level([X]))
    expect(level([], { tasks: [task('call', { doneOn: TODAY, minutes: 5 })] })).toBe(level([{ tasks: 1 }]))
  })
  it('asks for less on a day full of classes', () => {
    const classes = [{ ...base, id: 'c', courseId: 'x', day: 0, start: '09:00', end: '13:00' }]
    expect(level([{ tasks: 2 }], { classes })).toBe(level([X]))
    expect(level([{ tasks: 1 }], { classes })).toBeLessThan(level([X]))
  })
  it('does not change the past when something is deleted later', () => {
    const gone = (deletedAt: string) => level([], { tasks: [task('t', { doneOn: addDays(TODAY, -1), deletedAt })] })
    expect(gone(at(12).toISOString())).toBeGreaterThan(0)
    expect(gone(new Date(2026, 11, 27, 12).toISOString())).toBe(0)
  })
  it('never punishes doing more, or closing a day', () => {
    let seed = 7
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let round = 0; round < 300; round++) {
      const days: Past[] = Array.from({ length: 25 }, () => ({ tasks: Math.floor(random() * 6), habits: Math.floor(random() * 4), closed: random() < 0.4, minimum: random() < 0.15 }))
      const i = Math.floor(random() * days.length)
      const change = (x: Partial<Past>) => level(days.map((day, k) => (k === i ? { ...day, ...x } : day)))
      expect(change({ tasks: days[i].tasks! + 1 })).toBeGreaterThanOrEqual(level(days) - 1e-12)
      expect(change({ closed: true })).toBeGreaterThanOrEqual(level(days) - 1e-12)
    }
  })
})

describe('pomodoro', () => {
  it('gives the long break after the last round, then starts over', () => {
    expect(nextPhase({ phase: 'focus', round: 1 }, defaultSettings)).toMatchObject({ phase: 'short', minutes: 5 })
    expect(nextPhase({ phase: 'short', round: 1 }, defaultSettings)).toMatchObject({ phase: 'focus', round: 2 })
    expect(nextPhase({ phase: 'focus', round: 4 }, defaultSettings)).toMatchObject({ phase: 'long', minutes: 15 })
    expect(nextPhase({ phase: 'long', round: 4 }, defaultSettings)).toMatchObject({ phase: 'focus', round: 1 })
  })
})

describe('sky', () => {
  it('follows the clock', () =>
    expect([4, 5, 10, 17, 21].map((h) => skyAt(at(h)))).toEqual(['night', 'dawn', 'day', 'dusk', 'night']))
})

describe('backups', () => {
  it('round-trips', () => expect(readDB(JSON.stringify(emptyDB()))?.areas).toHaveLength(4))
  it('refuses anything else', () => {
    for (const bad of [null, '', 'nope', '{}', '{"version":1}', '{"version":2}', '{"version":1,"tasks":[null]}', '{"version":3}']) expect(readDB(bad)).toBeNull()
  })
})

describe('planning revision', () => {
  const exam = task('exam', { kind: 'exam', due: addDays(TODAY, 11) })
  const days = (...n: number[]) => n.map((x) => addDays(TODAY, x))
  it('spreads topics in order, before the exam, with a last session the day before', () => {
    const plan = planRevision(make({ tasks: [exam] }), exam, ['a', 'b', 'c'], TODAY)
    expect(plan.map((p) => p.title)).toEqual(['a', 'b', 'c', LAST_SESSION])
    expect(plan.map((p) => p.date)).toEqual(days(1, 4, 7, 10))
  })
  it('keeps later sessions with their exam, and brings up an exam nobody planned for', () => {
    const later = task('later', { examId: 'exam', plan: addDays(TODAY, 2) })
    expect(dayPlan(make({ tasks: [exam] }), TODAY, at(10)).comingUp.map((t) => t.id)).toEqual(['exam'])
    const d = make({ tasks: [exam, later] })
    expect(dayPlan(d, TODAY, at(10)).comingUp).toEqual([])
    expect(waitsWithExam(d, later, TODAY)).toBe(true)
    expect(waitsWithExam(d, later, addDays(TODAY, 2))).toBe(false)
    // Without its exam, a session must not disappear from the lists.
    expect(waitsWithExam(make({ tasks: [later] }), later, TODAY)).toBe(false)
  })
  it('prefers lighter days', () => {
    const d = make({ tasks: [task('busy', { plan: addDays(TODAY, 1), minutes: 120 })] })
    expect(spreadDays(d, 2, TODAY, addDays(TODAY, 5))).toEqual(days(2, 3))
  })
  it('shares days when there are more topics than days, and uses today when the exam is tomorrow', () => {
    expect(spreadDays(make({}), 4, TODAY, addDays(TODAY, 3))).toEqual(days(1, 1, 2, 2))
    expect(spreadDays(make({}), 2, TODAY, addDays(TODAY, 1))).toEqual(days(0, 0))
  })
  it('gives missed sessions new days, clears them with the exam, and can bring them back', () => {
    const s = (id: string, ago: number, t: Partial<Task> = {}) => task(id, { kind: 'revision', examId: 'exam', plan: addDays(TODAY, -ago), ...t })
    db.set(make({ tasks: [exam, s('x', 3, { doneOn: addDays(TODAY, -3) }), s('y', 2), s('z', 1)] }))
    spreadAgain(exam, TODAY)
    expect(sessionsOf(db.get(), 'exam').map((t) => t.plan)).toEqual(days(-3, 1, 6))
    toggleTask(exam, TODAY)
    expect(sessionsOf(db.get(), 'exam').map((t) => t.id)).toEqual(['x'])
    toasts.get()!.action!.run()
    expect(sessionsOf(db.get(), 'exam')).toHaveLength(3)
    removeWithUndo('tasks', 'exam', 'exam')
    expect(live(db.get().tasks).map((t) => t.id)).toEqual(['x'])
    toasts.get()!.action!.run()
    expect(live(db.get().tasks)).toHaveLength(4)
  })
})

describe('repeating tasks', () => {
  const [MON, TUE, WED, THU, FRI, SAT] = [0, 1, 2, 3, 4, 5]
  const on = (n: number) => addDays(TODAY, n)
  const every = (repeat: Repeat, t: Partial<Task> = {}) => task('t', { areaId: 'home', plan: TODAY, repeat, ...t })
  /** The days it shows up on Today over some days, ticked off on every day in `done`. */
  const seen = (t: Task, days: number, done: (n: number) => boolean) => {
    db.set(make({ tasks: [t] }))
    return Array.from({ length: days }, (_, n) => n).filter((n) => {
      const today = dayPlan(db.get(), on(n), at(10)).tasks
      expect(today.length).toBeLessThanOrEqual(1)
      if (today[0] && done(n)) toggleTask(today[0], on(n))
      return today.length
    })
  }

  it('washes the dishes on Monday, Wednesday and Friday, done or not', () => {
    const dishes = every({ days: [MON, WED, FRI] })
    expect(seen(dishes, 14, () => true)).toEqual([0, 2, 4, 7, 9, 11])
    expect(seen(dishes, 14, () => false)).toEqual([0, 2, 4, 7, 9, 11])
    expect(seen(dishes, 14, (n) => n !== 2 && n !== 4)).toEqual([0, 2, 4, 7, 9, 11])
  })
  it('studies for the internship on weekdays, and stops at the end', () => {
    const study = every({ days: [MON, TUE, WED, THU, FRI], until: on(9) })
    expect(seen(study, 20, () => true)).toEqual([0, 1, 2, 3, 4, 7, 8, 9])
    expect(seen(study, 20, () => false)).toEqual([0, 1, 2, 3, 4, 7, 8, 9])
    expect(openTasks(db.get(), on(10))).toEqual([])
  })
  it('counts days from the last time it was done, and waits until it is', () => {
    expect(seen(every({ every: 3 }), 10, () => true)).toEqual([0, 3, 6, 9])
    expect(seen(every({ every: 3 }), 6, (n) => n === 1)).toEqual([0, 1, 4, 5])
  })
  it('goes back to its days after one time was put off, done early or skipped', () => {
    const laundry = every({ days: [MON, THU] })
    const next = () => openTasks(db.get(), TODAY)[0]?.plan
    db.set(make({ tasks: [laundry] }))
    putOff([laundry], TODAY)
    expect(next()).toBe(on(1))
    toggleTask(openTasks(db.get(), on(1))[0], on(1))
    expect(next()).toBe(on(3))
    toggleTask(openTasks(db.get(), on(2))[0], on(2))
    expect(next()).toBe(on(7))
    skip(openTasks(db.get(), on(3))[0], on(3))
    expect(next()).toBe(on(10))
    toasts.get()!.action!.run()
    expect(next()).toBe(on(7))
    db.set(make({ tasks: [every({ days: [MON], until: on(6) })] }))
    skip(openTasks(db.get(), TODAY)[0], TODAY)
    expect(next()).toBeUndefined()
  })
  it('takes its next copy back when unticked, also after a missed day', () => {
    db.set(make({ tasks: [every({ days: [MON, WED, FRI] })] }))
    // Missed on Monday and done early on Tuesday, for Wednesday.
    toggleTask(openTasks(db.get(), on(1))[0], on(1))
    expect(openTasks(db.get(), on(1)).map((t) => t.plan)).toEqual([on(4)])
    toggleTask(live(db.get().tasks).find((t) => t.doneOn)!, on(1))
    expect(openTasks(db.get(), on(1)).map((t) => t.plan)).toEqual([on(2)])
  })
  it('keeps a missed deadline, and counts homework up', () => {
    const next = nextTime(task('p', { title: 'Problem set 9', kind: 'homework', due: TODAY, star: TODAY, repeat: { days: [MON] } }), TODAY)
    expect(next).toMatchObject({ title: 'Problem set 10', due: on(7), star: undefined, doneOn: undefined })
    expect(next!.plan).toBeUndefined()
    const late = every({ days: [SAT] }, { due: on(-2), plan: undefined })
    expect(dayPlan(make({ tasks: [late] }), TODAY, at(10)).tasks.map((t) => t.due)).toEqual([on(-2)])
    expect(nextTime(late, TODAY)!.due).toBe(on(5))
  })
  it('makes one copy when ticked, and each copy makes the next', () => {
    db.set(make({ tasks: [task('p', { due: TODAY, repeat: { days: [MON] } })] }))
    const p = () => db.get().tasks.find((t) => t.id === 'p')!
    for (const count of [2, 1, 2]) {
      toggleTask(p(), TODAY)
      expect(live(db.get().tasks)).toHaveLength(count)
    }
    toggleTask(live(db.get().tasks).find((t) => t.id !== 'p')!, on(7))
    expect(live(db.get().tasks).map((t) => t.due)).toEqual([TODAY, on(7), on(14)])
  })
  it('counts towards the days it will be on', () => {
    const d = make({ tasks: [every({ days: [MON, WED], until: on(8) }, { minutes: 20 })] })
    expect([0, 1, 2, 7, 9].map((n) => dayLoad(d, on(n)).planned)).toEqual([20, 0, 20, 20, 0])
  })
  it('says when it repeats', () => {
    expect([[0, 1, 2, 3, 4, 5, 6], [0, 1, 2, 3, 4], [5, 6], [3], [4, 0, 2], [1, 3]].map(daysLabel)).toEqual(['every day', 'every weekday', 'every weekend', 'every Thursday', 'every Mon, Wed and Fri', 'every Tue and Thu'])
    expect(repeatLabel({ every: 10 }, TODAY)).toBe('every 10 days')
    expect(repeatLabel({ days: [0, 1, 2, 3, 4], until: '2027-01-15' }, TODAY)).toBe('every weekday until 15 Jan')
  })
})

describe('data from the first version', () => {
  const today = dayOf(new Date())
  const ago = (n: number) => addDays(today, -n)
  const routine = (id: string, type: string, every: number, more = {}) => ({ ...base, id, title: id, type, every, days: [0, 2], startedOn: ago(30), ...more })
  const log = (routineId: string, n: number, more = {}) => ({ ...base, id: `${routineId}:${n}`, routineId, date: ago(n), ...more })
  const { habits, ...rest } = emptyDB()
  const old = {
    ...rest, version: 1,
    areas: [{ ...base, id: 'uni', name: 'Uni' }, { ...base, id: 'home', name: 'Home' }, { ...base, id: 'work', name: 'Job' }],
    tasks: [task('once', { due: today, minutes: 45 }), { ...task('weekly', { due: today }), weekly: true }, { ...task('plants', { title: 'Plants' }), weekly: true }],
    routines: [routine('read', 'habit', 7), routine('dishes', 'chore', 7), routine('bath', 'chore', 10), routine('gone', 'chore', 5, { deletedAt: 'x' }), routine('daily', 'chore', 1)],
    logs: [log('read', 1), log('dishes', 2), log('dishes', 9), log('bath', 4), log('bath', 14, { deletedAt: 'x' }), log('gone', 3)],
  }
  const d = readDB(JSON.stringify(old))!
  const get = (id: string) => d.tasks.find((t) => t.id === id)!

  it('keeps habits and what was done', () => {
    expect(d.version).toBe(2)
    expect(d.habits).toEqual([{ ...base, id: 'read', title: 'read', days: [0, 2], startedOn: ago(30) }])
    expect(d.logs.map((l) => [l.habitId, l.date])).toEqual([['read', ago(1)]])
    expect(d.tasks.filter((t) => t.doneOn).map((t) => [t.title, t.doneOn])).toEqual([['dishes', ago(2)], ['dishes', ago(9)], ['bath', ago(4)], ['gone', ago(3)]])
  })
  it('turns chores into tasks that repeat', () => {
    expect(get('dishes')).toMatchObject({ areaId: 'home', plan: addDays(today, 5), repeat: { days: [weekday(ago(2))] } })
    expect(get('bath')).toMatchObject({ plan: addDays(today, 6), repeat: { every: 10 } })
    expect(get('daily')).toMatchObject({ plan: today, repeat: { days: [0, 1, 2, 3, 4, 5, 6] } })
    expect(live(d.tasks).some((t) => t.id === 'gone')).toBe(false)
  })
  it('keeps every other task, and repeats the weekly ones on their weekday', () => {
    expect(get('once')).toEqual(old.tasks[0])
    expect(get('weekly')).toMatchObject({ due: today, repeat: { days: [weekday(today)] } })
    expect(get('plants')).toMatchObject({ plan: today, repeat: { days: [weekday(today)] } })
    expect(d.areas.map((a) => a.name)).toEqual(['Uni', 'Chores', 'Job'])
  })
  it('changes nothing the second time', () => expect(readDB(JSON.stringify(d))).toEqual(JSON.parse(JSON.stringify(d))))
})

describe('a day that is too full', () => {
  const full = (tasks: Task[]) => {
    const d = make({ tasks })
    const p = dayPlan(d, TODAY, at(20)) // two hours left
    return canWait(d, p, TODAY).map((t) => t.id)
  }
  it('moves the least urgent, and only as much as needed', () => {
    const tasks = [task('star', { star: TODAY, minutes: 60 }), task('a', { plan: TODAY, due: addDays(TODAY, 2), minutes: 60 }), task('b', { plan: TODAY, due: addDays(TODAY, 5), minutes: 60 })]
    expect(full(tasks)).toEqual(['b'])
    expect(full([...tasks, task('c', { plan: TODAY, due: addDays(TODAY, 9), minutes: 30 })])).toEqual(['c', 'b'])
  })
  it('keeps priorities, what is due, and revision for an exam tomorrow', () => {
    expect(full([
      task('star', { star: TODAY, minutes: 90 }), task('due', { due: TODAY, minutes: 90 }), task('unknown', { plan: TODAY }),
      task('exam', { kind: 'exam', due: addDays(TODAY, 1) }), task('session', { examId: 'exam', plan: TODAY, minutes: 90 }),
    ])).toEqual([])
  })
})

it('knows which course homework is most likely for', () => {
  const d = make({ classes: [{ ...base, id: 'a', courseId: 'x', day: 0, start: '09:00', end: '10:30' }, { ...base, id: 'b', courseId: 'y', day: 0, start: '10:45', end: '12:00' }] })
  expect([8 * 60, 10 * 60, 10 * 60 + 40, 10 * 60 + 50, 12 * 60 + 20, 13 * 60].map((m) => currentCourse(d, TODAY, m))).toEqual([undefined, 'x', 'x', 'y', 'y', undefined])
})

it('adds up what a day already holds', () => {
  const d = make({
    classes: [{ ...base, id: 'c', courseId: 'x', day: 0, start: '09:00', end: '10:30' }],
    tasks: [task('a', { plan: TODAY, minutes: 30 }), task('b', { due: TODAY }), task('moved', { due: TODAY, plan: addDays(TODAY, 1) }), task('done', { due: TODAY, doneOn: TODAY })],
  })
  expect(dayLoad(d, TODAY)).toEqual({ tasks: 2, planned: 30, inClass: 90 })
  expect(dayLoad(d, TODAY, 10 * 60, 'a')).toEqual({ tasks: 1, planned: 0, inClass: 30 })
})
