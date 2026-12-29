import { useEffect, useRef, useState } from 'react'
import { spreadAgain, toggleTask } from '../data/actions'
import { DAY_NAMES, daysBetween, duration, relativeDay, weekday } from '../data/dates'
import { planRevision, sessionsOf } from '../data/plan'
import { db, put } from '../data/store'
import { revisionProgress } from '../tasks/TaskRow'
import { Check, Field, SheetFrame, Stepper } from '../ui/parts'
import { close, open, toast, useToday } from '../ui/ui'

const sessions = (n: number) => `${n} ${n === 1 ? 'session' : 'sessions'}`

/** Turns an exam and its topics into sessions on the days before it. */
export function Revision({ examId, draft = '' }: { examId: string; draft?: string }) {
  const d = db.use()
  const today = useToday()
  const [text, setText] = useState(draft)
  const [minutes, setMinutes] = useState(45)
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(!!draft)
  // Closed by accident with topics typed: offer them back.
  const typed = useRef(text)
  useEffect(() => { typed.current = text })
  useEffect(() => () => {
    const topics = typed.current
    if (topics.trim()) toast('Topics not saved', { label: 'Bring them back', run: () => open({ type: 'revision', examId, topics }) })
  }, [])
  const exam = d.tasks.find((t) => t.id === examId)
  if (!exam?.due) return null

  const course = d.courses.find((c) => c.id === exam.courseId)?.name
  const planned = sessionsOf(d, examId)
  const left = planned.filter((t) => !t.doneOn)
  const missed = left.some((t) => t.plan && t.plan < today)
  const writing = adding || !planned.length
  const topics = text.split('\n').map((t) => t.trim()).filter(Boolean)
  const plan = planRevision(d, exam, topics, today)
  const busiest = Math.max(0, ...plan.map((p) => plan.filter((x) => x.date === p.date).length))
  const inDays = daysBetween(today, exam.due)

  const save = () => {
    if (!plan.length) return setError('Write at least one topic first.')
    plan.forEach((p) => put('tasks', { title: p.title, areaId: exam.areaId, kind: 'revision', courseId: exam.courseId, examId, plan: p.date, minutes }))
    setText('')
    toast(`${sessions(plan.length)} planned, starting ${relativeDay(plan[0].date, today)}`)
    close()
  }

  return (
    <SheetFrame title="Revision" action={writing ? 'Save' : undefined} onSubmit={save}>
      <div className="lead">
        <h3>{exam.title}</h3>
        <p className="hint">{[course, inDays === 1 ? 'tomorrow' : `in ${inDays} days`].filter(Boolean).join(', ')}</p>
      </div>

      {!!planned.length && (
        <section>
          <h3>{revisionProgress(d, exam)}</h3>
          <ul className="rows">
            {planned.map((t) => (
              <li key={t.id} className={t.doneOn ? 'row row-done' : 'row'}>
                <Check done={!!t.doneOn} label={t.title} onClick={() => toggleTask(t, today)} />
                <button type="button" className="row-main" onClick={() => open({ type: 'task', id: t.id })}>
                  <span className="row-title">{t.title}</span>
                  {!t.doneOn && t.plan && (
                    <span className={t.plan < today ? 'row-meta late' : 'row-meta'}>{[t.plan < today ? `missed ${relativeDay(t.plan, today)}` : relativeDay(t.plan, today), t.minutes && duration(t.minutes)].filter(Boolean).join(', ')}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!writing && (
        <div className="sheet-foot">
          {!!left.length && <button type="button" className={missed ? 'button' : 'button button-quiet'} onClick={() => spreadAgain(exam, today)}>Give the rest new days</button>}
          <button type="button" className={left.length ? 'text-button' : 'button button-quiet'} onClick={() => setAdding(true)}>Add topics</button>
        </div>
      )}

      {writing && (
        <>
          <Field label={planned.length ? 'More topics, one per line' : 'Topics, one per line'} hint={error || 'Chapters, themes, past papers. Each one becomes a session.'}>
            <textarea autoFocus={adding} rows={Math.max(3, text.split('\n').length + 1)} value={text} aria-invalid={!!error} onChange={(e) => { setText(e.target.value); setError('') }} />
          </Field>
          <Stepper label="Each session" value={minutes} step={15} max={180} unit={duration} onChange={(n) => setMinutes(n ?? 15)} />
        </>
      )}

      {!!plan.length && (
        <section>
          <h3>Your plan</h3>
          <p className="hint">
            {sessions(plan.length)}, {duration(plan.length * minutes)} in total, on your lighter days.
            {busiest > 2 && ` Some days get ${busiest}, so consider grouping topics.`}
          </p>
          <ul className="rows">
            {plan.map((p, i) => (
              <li key={i} className="row">
                <span className="row-date"><b>{Number(p.date.slice(8))}</b>{DAY_NAMES[weekday(p.date)].slice(0, 3)}</span>
                <span className="row-main"><span className="row-title">{p.title}</span></span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </SheetFrame>
  )
}
