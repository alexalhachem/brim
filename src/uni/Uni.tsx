import { useState } from 'react'
import { DAY_NAMES, weekday } from '../data/dates'
import { byUrgency } from '../data/plan'
import { db, live } from '../data/store'
import { TaskRow } from '../tasks/TaskRow'
import { Choice, Empty } from '../ui/parts'
import { open, useToday } from '../ui/ui'

type View = 'due' | 'week' | 'courses'

export function Uni() {
  const d = db.use()
  const today = useToday()
  const [view, setView] = useState<View>('due')
  const courses = live(d.courses)
  const classes = live(d.classes)
  const work = live(d.tasks).filter((t) => t.areaId === 'uni' && !t.doneOn).sort(byUrgency(today))
  const exams = work.filter((t) => t.kind === 'exam')
  const rest = work.filter((t) => t.kind !== 'exam')
  const courseName = (id: string) => courses.find((c) => c.id === id)?.name ?? 'Deleted course'
  const addWork = () => open({ type: 'task', preset: { areaId: 'uni', kind: 'homework' } })

  return (
    <main className={view === 'week' ? 'page page-wide' : 'page'}>
      <header className="page-head"><h1>{d.areas.find((a) => a.id === 'uni')?.name ?? 'Uni'}</h1></header>
      <Choice label="View" value={view} onChange={setView}
        options={[{ value: 'due', label: 'Due' }, { value: 'week', label: 'Timetable' }, { value: 'courses', label: 'Courses' }]} />

      {view === 'due' && (
        <>
          {!work.length && <Empty action="Add homework" onAction={addWork}>No homework, exams or revision waiting.</Empty>}
          {!!exams.length && <section><h2>Exams</h2><ul className="rows">{exams.map((t) => <TaskRow key={t.id} task={t} today={today} showArea={false} />)}</ul></section>}
          {!!rest.length && <section><h2>Homework and revision</h2><ul className="rows">{rest.map((t) => <TaskRow key={t.id} task={t} today={today} showArea={false} />)}</ul></section>}
        </>
      )}

      {view === 'week' && (
        <>
          {!classes.length && (
            <Empty action={courses.length ? 'Add a class' : 'Add your first course'} onAction={() => open(courses.length ? { type: 'class' } : { type: 'course' })}>
              Enter your week once. Each class then appears on Today by itself.
            </Empty>
          )}
          {!!classes.length && (
            <div className="week">
              {DAY_NAMES.map((name, day) => {
                const slots = classes.filter((c) => c.day === day).sort((a, b) => a.start.localeCompare(b.start))
                if (!slots.length) return null
                return (
                  <section key={name} className={weekday(today) === day ? 'week-today' : undefined}>
                    <h2>{name}</h2>
                    <ul className="slots">
                      {slots.map((c) => (
                        <li key={c.id}>
                          <button type="button" className="slot" onClick={() => open({ type: 'class', id: c.id })}>
                            <span className="slot-time">{c.start}<span>{c.end}</span></span>
                            <span className="row-title">{courseName(c.courseId)}{c.room && <span className="row-meta">{c.room}</span>}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                )
              })}
            </div>
          )}
          {!!classes.length && <button type="button" className="button button-quiet" onClick={() => open({ type: 'class' })}>Add a class</button>}
        </>
      )}

      {view === 'courses' && (
        <>
          {!courses.length && <Empty action="Add a course" onAction={() => open({ type: 'course' })}>Courses tie your classes, homework and exams together.</Empty>}
          {!!courses.length && (
            <ul className="rows rows-plain">
              {courses.map((c) => {
                const n = work.filter((t) => t.courseId === c.id).length
                return (
                  <li key={c.id} className="row">
                    <button type="button" className="row-main" onClick={() => open({ type: 'course', id: c.id })}>
                      <span className="row-title">{c.name}</span>
                      <span className="row-meta">{n ? `${n} open` : 'Nothing open'}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          {!!courses.length && <button type="button" className="button button-quiet" onClick={() => open({ type: 'course' })}>Add a course</button>}
        </>
      )}
    </main>
  )
}
