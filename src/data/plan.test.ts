import { describe, expect, it } from 'vitest'
import { nextPhase } from '../focus/timer'
import { addDays, dayOf, dueLabel, weekday } from './dates'
import { spreadAgain, toggleTask, removeWithUndo } from './actions'
import { canWait, choreDueIn, currentCourse, dayLoad, dayPlan, flowOn, habitRun, LAST_SESSION, nextClass, nextWeekly, planRevision, sessionsOf, spreadDays, waitsWithExam } from './plan'
import { skyAt } from '../sky/sky'
import { db, defaultSettings, emptyDB, live, readDB } from './store'
import { toasts } from '../ui/ui'
import type { DB, Routine, Task } from './types'

const TODAY = '2026-12-28' // a Monday
const at = (h: number, m = 0) => new Date(2026, 11, 28, h, m)
const base = { updatedAt: '' }
const task = (id: string, t: Partial<Task> = {}): Task => ({ ...base, id, title: id, areaId: 'uni', kind: 'task', ...t })
const habit = (r: Partial<Routine> = {}): Routine => ({
  ...base, id: 'h', title: 'h', type: 'habit', days: [0, 1, 2, 3, 4, 5, 6], every: 7, startedOn: '2026-01-01', ...r,
})
const make = (p: Partial<DB>): DB => ({ ...emptyDB(), ...p })
const logs = (id: string, ...ago: number[]) =>
  ago.map((n) => ({ ...base, id: `${id}:${n}`, routineId: id, date: addDays(TODAY, -n) }))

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
      routines: [habit()],
    })
    const p = dayPlan(d, TODAY, at(10))
    expect(p.tasks.map((t) => t.id)).toEqual(['star'])
    expect(p.routines).toEqual([])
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
  /** One entry per day, oldest first, ending today: how many tasks were finished. A dash is a closed day with nothing done. */
  const after = (...days: (number | '-')[]) => {
    const date = (i: number) => addDays(TODAY, i - days.length + 1)
    return make({
      tasks: days.flatMap((n, i) => Array.from({ length: n === '-' ? 0 : n }, (_, k) => task(`${i}-${k}`, { doneOn: date(i) }))),
      days: days.flatMap((n, i) => (n === '-' ? [{ ...base, id: date(i), closed: true }] : [])),
    })
  }
  const level = (...days: (number | '-')[]) => flowOn(after(...days), TODAY).level
  const WEEK = [4, 4, 4, 4, 4, 4, 4]

  it('starts at nothing and is deep after a week of full days', () => {
    expect(level(0)).toBe(0)
    expect(level(4)).toBeCloseTo(0.3)
    expect(level(...WEEK)).toBeGreaterThan(0.9)
    expect(flowOn(after(...WEEK), TODAY).full).toBe(7)
  })
  it('rises with everything finished, but thirty small tasks are still one full day', () => {
    expect(level(4, 1)).toBeGreaterThan(level(4, 0))
    expect(level(4, 2)).toBeGreaterThan(level(4, 1))
    expect(level(30)).toBe(level(4))
  })
  it('never falls during a day', () => expect(level(...WEEK, 0)).toBe(level(...WEEK)))
  it('takes one quiet day lightly and a second in a row seriously', () => {
    const [full, one, two] = [level(...WEEK, 0), level(...WEEK, 0, 0), level(...WEEK, 0, 0, 0)]
    expect(one).toBeGreaterThan(0.7)
    expect(two / one).toBeLessThan(one / full)
    expect(level(...WEEK, 0, 0, 0, 0, 0, 0, 0, 0, 0)).toBeLessThan(0.1)
  })
  it('costs half as much when the day was closed', () =>
    expect(level(...WEEK, 0) - level(...WEEK, '-', 0)).toBeCloseTo((level(...WEEK, 0) - level(...WEEK, 0, 0)) / 2))
  it('counts habits for up to half a day, and 25 minutes of focus as one thing', () => {
    const many = ['a', 'b', 'c', 'd', 'e'].flatMap((id) => logs(id, 0))
    expect(flowOn(make({ logs: many }), TODAY).level).toBeCloseTo(0.15)
    expect(flowOn(make({ logs: many, sessions: [{ ...base, id: 's', date: TODAY, minutes: 50 }] }), TODAY).level).toBeCloseTo(0.3)
  })
})

describe('chores', () => {
  const chore = habit({ id: 'c', type: 'chore', every: 7 })
  it('returns a set number of days after it was done', () => {
    expect(choreDueIn(make({ logs: logs('c', 5) }), chore, TODAY)).toBe(2)
    expect(choreDueIn(make({ logs: logs('c', 9) }), chore, TODAY)).toBe(-2)
    expect(choreDueIn(make({}), chore, TODAY)).toBe(0)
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
    for (const bad of [null, '', 'nope', '{}', '{"version":1}', '{"version":1,"tasks":[null]}']) expect(readDB(bad)).toBeNull()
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

describe('weekly tasks', () => {
  it('comes back a week later with the next number', () => {
    const next = nextWeekly(task('p', { title: 'Problem set 9', kind: 'homework', due: TODAY, star: TODAY, weekly: true }), TODAY)
    expect(next).toMatchObject({ title: 'Problem set 10', due: addDays(TODAY, 7), star: undefined, doneOn: undefined })
    expect(next.plan).toBeUndefined()
  })
  it('skips weeks that have already passed', () => {
    expect(nextWeekly(task('p', { due: addDays(TODAY, -15) }), TODAY).due).toBe(addDays(TODAY, 6))
    expect(nextWeekly(task('p', { plan: TODAY }), TODAY).plan).toBe(addDays(TODAY, 7))
    expect(nextWeekly(task('p'), TODAY).plan).toBe(addDays(TODAY, 7))
  })
  it('makes one copy when ticked, and takes it back when unticked', () => {
    db.set(make({ tasks: [task('p', { due: TODAY, weekly: true })] }))
    const p = () => db.get().tasks.find((t) => t.id === 'p')!
    const count = () => live(db.get().tasks).length
    toggleTask(p(), TODAY)
    expect(count()).toBe(2)
    toggleTask(p(), TODAY)
    expect(count()).toBe(1)
    toggleTask(p(), TODAY)
    expect(count()).toBe(2)
    // The copy makes its own copy, two weeks after the first.
    toggleTask(live(db.get().tasks).find((t) => t.id !== 'p')!, addDays(TODAY, 7))
    expect(live(db.get().tasks).map((t) => t.due)).toEqual([TODAY, addDays(TODAY, 7), addDays(TODAY, 14)])
  })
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
