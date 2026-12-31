/** Sample data for the preview. Runs before the app starts, and only if nothing was saved. */
import { addDays, dayOf, weekday } from '../src/data/dates'
import { db, emptyDB } from '../src/data/store'
import type { DB, Task } from '../src/data/types'

const today = dayOf(new Date())
const updatedAt = new Date().toISOString()
const day = (n: number) => addDays(today, n)
const wd = (n: number) => weekday(day(n))
const task = (id: string, title: string, t: Partial<Task>): Task => ({ id, title, areaId: 'uni', kind: 'homework', updatedAt, ...t })
const every = [0, 1, 2, 3, 4, 5, 6]
const log = (habitId: string, ...ago: number[]) =>
  ago.map((n) => ({ id: `${habitId}:${day(-n)}`, habitId, date: day(-n), updatedAt }))

const sample: DB = {
  ...emptyDB(),
  courses: [['la', 'Linear Algebra'], ['mi', 'Microeconomics'], ['st', 'Statistics']].map(([id, name]) => ({ id, name, updatedAt })),
  classes: [
    { id: 'c1', courseId: 'la', day: wd(0), start: '09:00', end: '10:30', room: 'B204' },
    { id: 'c2', courseId: 'mi', day: wd(0), start: '14:00', end: '15:30', room: 'Hall 2' },
    { id: 'c3', courseId: 'st', day: wd(1), start: '10:00', end: '12:00', room: 'A110' },
    { id: 'c4', courseId: 'la', day: wd(3), start: '13:00', end: '14:30', room: 'B204' },
  ].map((c) => ({ ...c, updatedAt })),
  tasks: [
    task('t1', 'Problem set 4', { courseId: 'la', due: today, star: today, firstStep: 'open the notes on eigenvalues', repeat: { days: [wd(0)] } }),
    task('t2', 'Email the internship office', { areaId: 'work', kind: 'task', due: day(-1) }),
    task('t3', 'Read chapter 6', { courseId: 'mi', due: day(2), minutes: 45 }),
    task('t4', 'Midterm', { courseId: 'mi', kind: 'exam', due: day(11) }),
    task('t5', 'Renew train pass', { areaId: 'personal', kind: 'task' }),
    task('t7', 'Wash the dishes', { areaId: 'home', kind: 'task', plan: today, repeat: { days: [wd(0), wd(2), wd(4)] } }),
    task('t8', 'Laundry', { areaId: 'home', kind: 'task', plan: day(1), repeat: { days: [wd(1), wd(3)] } }),
    task('t9', 'Study for the internship', { areaId: 'work', kind: 'task', plan: day(1), minutes: 45, repeat: { days: [0, 1, 2, 3, 4], until: day(18) } }),
    task('t6', 'Print the lab report', { courseId: 'st', due: today, doneOn: today }),
  ],
  habits: [
    { id: 'r1', title: 'Meditate 10 minutes', days: every },
    { id: 'r2', title: 'Read before bed', days: every },
    { id: 'r3', title: 'Training', days: [wd(1), wd(3), wd(5)] },
  ].map((h) => ({ ...h, startedOn: day(-30), updatedAt })),
  logs: [...log('r1', 1, 2, 4, 5, 6), ...log('r2', 1, 3), ...log('r3', 2, 4, 6, 9)],
  days: [1, 2, 3].map((n) => ({ id: day(-n), closed: true, updatedAt })),
}

/** Fills the last days, so the preview can show any flow level. A real one takes about two weeks to build. */
const FULL_DAYS = [0, 2, 6, 11, 30]
const withFlow = (d: DB, step: number): DB => ({
  ...d,
  tasks: [
    ...d.tasks.filter((t) => !t.id.startsWith('past')),
    ...Array.from({ length: FULL_DAYS[step] * 4 }, (_, i) => task(`past${i}`, 'Done before', { doneOn: day(-1 - Math.floor(i / 4)) })),
  ],
  logs: step ? d.logs : d.logs.filter((l) => l.date === today),
})
addEventListener('message', (e) => {
  if (e.source === parent && FULL_DAYS[e.data?.flow] !== undefined) db.set(withFlow(db.get(), e.data.flow))
})

if (!db.get().tasks.length && !db.get().habits.length) db.set(withFlow(sample, 2))

// Inside the drawn phone, leave room for its status bar and home indicator.
if (location.hash === '#framed') {
  document.documentElement.style.setProperty('--safe-top', '50px')
  document.documentElement.style.setProperty('--safe-bottom', '26px')
}
