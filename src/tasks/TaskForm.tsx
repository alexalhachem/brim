import { Play } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { removeWithUndo, spreadAgain } from '../data/actions'
import { addDays, duration, relativeDay } from '../data/dates'
import { nextClass, nextWeekly, sessionsOf } from '../data/plan'
import { db, live, put } from '../data/store'
import type { Task, TaskKind } from '../data/types'
import { readWords, type Words } from '../data/words'
import { Choice, Field, SheetFrame, Stepper } from '../ui/parts'
import { close, open, toast, useToday, type Sheet } from '../ui/ui'
import { LoadHint } from './LoadHint'
import { revisionProgress } from './TaskRow'

const KINDS: { value: TaskKind; label: string }[] = [
  { value: 'homework', label: 'Homework' }, { value: 'exam', label: 'Exam' },
  { value: 'revision', label: 'Revision' }, { value: 'task', label: 'Other' },
]

export function TaskForm({ id, preset }: { id?: string; preset?: Partial<Task> }) {
  const d = db.use()
  const today = useToday()
  const old = d.tasks.find((t) => t.id === id)
  const areas = live(d.areas)
  const courses = live(d.courses)
  const [t, setT] = useState<Partial<Task>>(() => {
    if (old) return { ...old, ...preset }
    const areaId = areas.some((a) => a.id === preset?.areaId) ? preset!.areaId : areas.find((a) => a.id !== 'uni')?.id ?? areas[0]?.id
    return { kind: 'task', ...preset, areaId }
  })
  const [error, setError] = useState('')
  const [asWritten, setAsWritten] = useState(!!old)
  const [more, setMore] = useState(!!(old?.minutes || old?.firstStep || old?.weekly))
  const isUni = t.areaId === 'uni'

  // What the typed words mean. Coursework has deadlines, anything else gets a day to do it.
  const words = asWritten ? undefined : readWords(t.title ?? '', today)
  const isDeadline = words?.isDeadline ?? (isUni && t.kind !== 'revision')
  const shown: Partial<Task> = {
    ...t,
    ...(words?.date && (isDeadline ? { due: words.date } : { plan: words.date })),
    ...(words?.minutes && { minutes: words.minutes }),
    ...(words?.weekly && { weekly: true }),
  }
  const set = (p: Partial<Task>) => setT((x) => ({ ...x, ...p }))
  // Choosing something by hand settles what was typed, and the words leave the title.
  const decide = (p: Partial<Task>) => setT({ ...shown, title: words?.title ?? t.title, ...p })

  /** Returns the saved task, or nothing if it has no name yet. */
  const settled = useRef(false)
  const save = (): Task | undefined => {
    const title = (words?.title ?? t.title)?.trim()
    if (!title) return void setError('Give it a name first.')
    settled.current = true
    const id = put('tasks', { ...shown, title, kind: isUni ? t.kind : 'task', courseId: isUni ? t.courseId || undefined : undefined })
    return db.get().tasks.find((x) => x.id === id)
  }
  const saveAndClose = () => {
    const saved = save()
    if (!saved) return
    const isExam = saved.kind === 'exam' && saved.due && saved.due > addDays(today, 1)
    if (isExam && !old) toast('Exam added', { label: 'Plan revision', run: () => open({ type: 'revision', examId: saved.id }) })
    else if (isExam && saved.due !== old?.due && sessionsOf(db.get(), saved.id).some((x) => !x.doneOn)) toast('Exam moved', { label: 'Move the sessions', run: () => spreadAgain(saved, today) })
    else if (!old) toast(saved.plan === today || (!saved.plan && saved.due && saved.due <= today) ? 'Added to today' : `Added${saved.plan ?? saved.due ? ` for ${relativeDay((saved.plan ?? saved.due)!, today)}` : ''}`)
    close()
  }
  const saveAndOpen = (next: (id: string) => Sheet) => {
    const saved = save()
    if (saved) open(next(saved.id))
  }

  // Closed by accident with something typed: offer it back instead of losing it.
  const draft = useRef(t)
  useEffect(() => { draft.current = t })
  useEffect(() => () => {
    const { current } = draft
    const unchanged = old && JSON.stringify(current) === JSON.stringify(old)
    if (settled.current || !current.title?.trim() || unchanged) return
    toast(old ? 'Changes not saved' : 'Task not saved', { label: 'Bring it back', run: () => open({ type: 'task', id, preset: current }) })
  }, [])

  const upcoming = isUni && t.courseId && !shown.due ? nextClass(d, t.courseId, today, 24 * 60) : undefined

  return (
    <SheetFrame title={old ? 'Edit task' : 'New task'} action="Save" onSubmit={saveAndClose}>
      <div className="field">
        <Field label="What needs doing?" hint={error}>
          <input autoFocus={!old} value={t.title ?? ''} aria-invalid={!!error} enterKeyHint="done"
            onChange={(e) => { set({ title: e.target.value }); setError('') }} />
        </Field>
        {!old && !error && (
          <p className="understood" role="status">
            {words
              ? <><span>{understood(words, isDeadline, today)}</span><button type="button" className="text-button" onClick={() => setAsWritten(true)}>Keep as written</button></>
              : !t.title && 'You can write it all at once: Essay Friday 45 min'}
          </p>
        )}
      </div>
      {areas.length > 0 && (
        <Choice label="Area" value={t.areaId ?? ''} onChange={(areaId) => set({ areaId, kind: areaId === 'uni' && t.kind === 'task' && !old ? 'homework' : t.kind })}
          options={areas.map((a) => ({ value: a.id, label: a.name }))} />
      )}
      {isUni && (
        <>
          <Choice label="Kind" value={t.kind ?? 'task'} options={KINDS} onChange={(kind) => set({ kind })} />
          {courses.length > 0 && (
            <Field label="Course">
              <select value={t.courseId ?? ''} onChange={(e) => set({ courseId: e.target.value })}>
                <option value="">None</option>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
          )}
        </>
      )}
      <div className="field">
        <span className="field-label">Do it on</span>
        <Choice label="Do it on" value={shown.plan === today ? 'today' : shown.plan === addDays(today, 1) ? 'tomorrow' : shown.plan ? 'other' : 'none'}
          onChange={(v) => decide({ plan: v === 'today' ? today : v === 'tomorrow' ? addDays(today, 1) : v === 'other' ? shown.plan ?? addDays(today, 2) : undefined })}
          options={[{ value: 'none', label: 'Not set' }, { value: 'today', label: 'Today' }, { value: 'tomorrow', label: 'Tomorrow' }, { value: 'other', label: 'Pick' }]} />
        {shown.plan && shown.plan !== today && shown.plan !== addDays(today, 1) && (
          <input type="date" aria-label="Date to do it" value={shown.plan} onChange={(e) => decide({ plan: e.target.value || undefined })} />
        )}
        {shown.plan && shown.plan >= today && <LoadHint date={shown.plan} except={old?.id} />}
      </div>
      <div className="field">
        <Field label="Deadline">
          <input type="date" value={shown.due ?? ''} onChange={(e) => decide({ due: e.target.value || undefined })} />
        </Field>
        {upcoming && <button type="button" className="button button-quiet button-small" onClick={() => decide({ due: upcoming.date })}>Before the next class, {relativeDay(upcoming.date, today)}</button>}
      </div>
      {more ? (
        <>
          <Stepper label="Time needed" value={shown.minutes} step={15} empty="Not set" unit={duration} onChange={(minutes) => decide({ minutes })} />
          <Field label="Smallest first step" hint="Something you could do in two minutes, like opening the book on the right page.">
            <input value={t.firstStep ?? ''} onChange={(e) => set({ firstStep: e.target.value || undefined })} />
          </Field>
          <div className="field">
            <label className="switch">Every week<input type="checkbox" checked={!!shown.weekly} onChange={(e) => decide({ weekly: e.target.checked || undefined })} /></label>
            {shown.weekly && <p className="hint">{nextHint(shown, today)}</p>}
          </div>
        </>
      ) : (
        <button type="button" className="button button-quiet" onClick={() => setMore(true)}>Add time, a first step or a repeat</button>
      )}
      {old && (
        <div className="sheet-foot">
          {t.kind === 'exam' && isUni && t.due && t.due > today
            ? <button type="button" className="button button-quiet" onClick={() => saveAndOpen((examId) => ({ type: 'revision', examId }))}>{revisionProgress(d, old) ? 'See revision' : 'Plan revision'}</button>
            : <button type="button" className="button button-quiet" onClick={() => saveAndOpen((taskId) => ({ type: 'focus', taskId }))}><Play size={18} />Focus on this</button>}
          <button type="button" className="text-button" onClick={() => { settled.current = true; removeWithUndo('tasks', old.id, `"${old.title}"`); close() }}>Delete task</button>
        </div>
      )}
    </SheetFrame>
  )
}

function understood(w: Words, isDeadline: boolean, today: string) {
  const day = w.date && relativeDay(w.date, today)
  const text = [day && (isDeadline ? `due ${day}` : day), w.minutes && duration(w.minutes), w.weekly && 'every week'].filter(Boolean).join(', ')
  return text[0].toUpperCase() + text.slice(1)
}

function nextHint(t: Partial<Task>, today: string) {
  const next = nextWeekly({ id: '', areaId: '', updatedAt: '', kind: 'task', ...t, title: t.title?.trim() ?? '' }, today)
  return `When you finish it, ${next.title && next.title !== t.title?.trim() ? `"${next.title}"` : 'the next one'} appears for ${relativeDay((next.due ?? next.plan)!, today)}.`
}
