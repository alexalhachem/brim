import { useState } from 'react'
import { addDays, DAY_NAMES, daysBetween, duration, relativeDay, toMinutes, weekday } from '../data/dates'
import { byUrgency, nextClass, waitsWithExam } from '../data/plan'
import { db, live } from '../data/store'
import { revisionProgress, TaskRow } from '../tasks/TaskRow'
import { Choice, Empty } from '../ui/parts'
import { useGlide } from '../ui/useGlide'
import { open, useNow, useToday } from '../ui/ui'

type View = 'due' | 'week' | 'courses'

export function Uni() {
  const d = db.use()
  const today = useToday()
  const now = useNow()
  const page = useGlide()
  const [view, setView] = useState<View>('due')
  const [day, setDay] = useState(() => weekday(today))
  const courses = live(d.courses)
  const classes = live(d.classes)
  const work = live(d.tasks).filter((t) => t.areaId === 'uni' && !t.doneOn).sort(byUrgency(today))
  const exams = work.filter((t) => t.kind === 'exam')
  const rest = work.filter((t) => t.kind !== 'exam' && !waitsWithExam(d, t, today))
  const courseName = (id: string) => courses.find((c) => c.id === id)?.name ?? 'Deleted course'
  const addWork = () => open({ type: 'task', preset: { areaId: 'uni', kind: 'homework' } })

  return (
    <main ref={page} className={view === 'week' ? 'page page-wide' : 'page'}>
      <header className="page-head"><h1>{d.areas.find((a) => a.id === 'uni')?.name ?? 'Uni'}</h1></header>
      <Choice label="View" value={view} onChange={setView}
        options={[{ value: 'due', label: 'Due' }, { value: 'week', label: 'Timetable' }, { value: 'courses', label: 'Courses' }]} />

      {view === 'due' && (
        <>
          {!work.length && <Empty action="Add homework" onAction={addWork}>No homework, exams or revision waiting.</Empty>}
          {!!exams.length && <section><h2>Exams</h2>
            <ul className="tiles">
              {exams.map((t) => {
                const n = t.due ? daysBetween(today, t.due) : undefined
                return (
                  <li key={t.id}>
                    <div className="tile">
                      <button type="button" className="tile-main" onClick={() => open({ type: 'task', id: t.id })}>
                        <span className="tile-big">{n === undefined ? 'No date' : n < 0 ? 'Past' : n === 0 ? 'Today' : <>{n}<small>{n === 1 ? 'day' : 'days'}</small></>}</span>
                        <span className="row-title">{t.title}</span>
                        <span className="row-meta">{courses.find((c) => c.id === t.courseId)?.name ?? 'Exam'}</span>
                      </button>
                      {!!n && n > 0 && (
                        <button type="button" className="button button-quiet button-small" onClick={() => open({ type: 'revision', examId: t.id })}>{revisionProgress(d, t) ?? 'Plan revision'}</button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>}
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
              <div className="week-strip" role="group" aria-label="Day">
                {DAY_NAMES.map((name, i) => (
                  <button type="button" key={name} aria-label={name} aria-pressed={i === day} onClick={() => setDay(i)}>
                    {name[0]}<b>{Number(addDays(today, i - weekday(today)).slice(8))}</b>
                    <i className={classes.some((c) => c.day === i) ? 'busy' : ''} />
                  </button>
                ))}
              </div>
              {DAY_NAMES.map((name, i) => {
                const slots = classes.filter((c) => c.day === i).sort((a, b) => a.start.localeCompare(b.start))
                return (
                  <section key={name} className={i === day ? 'week-day chosen' : slots.length ? 'week-day' : 'week-day free'}>
                    <h2>{name}{weekday(today) === i && <span>, today</span>}</h2>
                    {!slots.length && <p className="on-sky">No classes.</p>}
                    <ul className="slots">
                      {slots.map((c, k) => (
                        <li key={c.id}>
                          {k > 0 && toMinutes(c.start) - toMinutes(slots[k - 1].end) >= 30 && (
                            <p className="gap">{duration(toMinutes(c.start) - toMinutes(slots[k - 1].end))} free</p>
                          )}
                          <button type="button" className="slot panel" onClick={() => open({ type: 'class', id: c.id })}>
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
          {!!classes.length && <button type="button" className="button button-quiet" onClick={() => open({ type: 'class', day })}>Add a class</button>}
        </>
      )}

      {view === 'courses' && (
        <>
          {!courses.length && <Empty action="Add a course" onAction={() => open({ type: 'course' })}>Courses tie your classes, homework and exams together.</Empty>}
          {!!courses.length && (
            <ul className="rows rows-plain">
              {courses.map((c) => {
                const n = work.filter((t) => t.courseId === c.id).length
                const next = nextClass(d, c.id, today, now.getHours() * 60 + now.getMinutes())
                return (
                  <li key={c.id} className="row">
                    <button type="button" className="row-main" onClick={() => open({ type: 'course', id: c.id })}>
                      <span className="row-title">{c.name}</span>
                      <span className="row-meta">{[n ? `${n} open` : 'Nothing open', next && `next class ${relativeDay(next.date, today)} at ${next.slot.start}`].filter(Boolean).join(', ')}</span>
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
