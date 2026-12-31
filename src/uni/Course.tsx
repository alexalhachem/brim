import { DAY_NAMES, minuteOf, relativeDay } from '../data/dates'
import { byUrgency, nextClass, openTasks, waitsWithExam } from '../data/plan'
import { db, live } from '../data/store'
import { TaskRow } from '../tasks/TaskRow'
import { SheetFrame } from '../ui/parts'
import { open, useNow, useToday } from '../ui/ui'

/** Everything about one course: what is due, and when it meets. */
export function Course({ id }: { id: string }) {
  const d = db.use()
  const today = useToday()
  const now = useNow()
  const course = d.courses.find((c) => c.id === id)
  if (!course) return null
  const classes = live(d.classes).filter((c) => c.courseId === id).sort((a, b) => a.day - b.day || a.start.localeCompare(b.start))
  const work = openTasks(d, today).filter((t) => t.courseId === id && !waitsWithExam(d, t, today)).sort(byUrgency(today))
  const next = nextClass(d, id, today, minuteOf(now))

  return (
    <SheetFrame title="Course">
      <div className="lead">
        <h3>{course.name}</h3>
        <p className="hint">{next ? `Next class ${relativeDay(next.date, today)} at ${next.slot.start}` : 'No classes in the timetable'}</p>
      </div>
      <section>
        <h3>To do</h3>
        {work.length ? <ul className="rows">{work.map((t) => <TaskRow key={t.id} task={t} today={today} hideCourse />)}</ul> : <p className="hint">Nothing open.</p>}
      </section>
      <div className="sheet-foot">
        <button type="button" className="button" onClick={() => open({ type: 'task', preset: { areaId: 'uni', kind: 'homework', courseId: id } })}>Add homework</button>
      </div>
      <section>
        <h3>Classes</h3>
        {!!classes.length && (
          <ul className="rows rows-plain">
            {classes.map((c) => (
              <li key={c.id} className="row">
                <button type="button" className="row-main" onClick={() => open({ type: 'class', id: c.id })}>
                  <span className="row-title">{DAY_NAMES[c.day]}, {c.start} to {c.end}</span>
                  {c.room && <span className="row-meta">{c.room}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
        <button type="button" className="button button-quiet" onClick={() => open({ type: 'class', courseId: id })}>Add a class</button>
      </section>
      <div className="sheet-foot"><button type="button" className="text-button" onClick={() => open({ type: 'course-form', id })}>Rename or delete</button></div>
    </SheetFrame>
  )
}
