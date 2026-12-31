import { Play } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { removeWithUndo, skip, spreadAgain } from '../data/actions'
import { addDays, daysLabel, duration, firstOn, relativeDay, weekday } from '../data/dates'
import { nextClass, openTasks, repeatLabel, seriesOf, sessionsOf } from '../data/plan'
import { db, live, put } from '../data/store'
import type { Repeat, Task, TaskKind } from '../data/types'
import { readWords, type Words } from '../data/words'
import { Choice, DateInput, DayPicker, Field, SheetFrame, Stepper } from '../ui/parts'
import { close, open, toast, useToday, type Sheet } from '../ui/ui'
import { LoadHint } from './LoadHint'
import { NewKind } from './NewKind'
import { revisionProgress } from './TaskRow'

const KINDS: { value: TaskKind; label: string }[] = [
  { value: 'homework', label: 'Homework' }, { value: 'exam', label: 'Exam' },
  { value: 'revision', label: 'Revision' }, { value: 'task', label: 'Other' },
]

const capital = (s: string) => s[0].toUpperCase() + s.slice(1)

export function TaskForm({ id, preset, still }: { id?: string; preset?: Partial<Task>; still?: boolean }) {
  const d = db.use()
  const today = useToday()
  const old = id ? openTasks(d, today).find((t) => t.id === id) ?? d.tasks.find((t) => t.id === id) : undefined
  const areas = live(d.areas)
  const courses = live(d.courses)
  const [t, setT] = useState<Partial<Task>>(() => {
    if (old) return { ...old, ...preset }
    const areaId = areas.some((a) => a.id === preset?.areaId) ? preset!.areaId : areas.find((a) => a.id !== 'uni')?.id ?? areas[0]?.id
    return { kind: 'task', ...preset, areaId }
  })
  const [error, setError] = useState<{ at: 'title' | 'repeat'; text: string }>()
  const [asWritten, setAsWritten] = useState(!!old)
  const [more, setMore] = useState(!!(old?.minutes || old?.firstStep))
  const isUni = t.areaId === 'uni'
  const isExam = isUni && t.kind === 'exam'

  // What the typed words mean. Coursework has deadlines, anything else gets a day to do it.
  const words = asWritten ? undefined : readWords(t.title ?? '', today)
  const isDeadline = isExam || (words?.isDeadline ?? (isUni && t.kind !== 'revision'))
  const shown: Partial<Task> = {
    ...t,
    ...(words?.date && (isDeadline ? { due: words.date } : { plan: words.date })),
    ...(words?.minutes && { minutes: words.minutes }),
    ...(words?.days && { repeat: { days: words.days, until: words.until } }),
  }
  const repeat = isExam ? undefined : shown.repeat
  // Homework is due on its days, anything else gets done on them.
  const dueOnDays = isUni && t.kind === 'homework'
  const set = (p: Partial<Task>) => setT((x) => ({ ...x, ...p }))
  // Choosing something by hand settles what was typed, and the words leave the title.
  const decide = (p: Partial<Task>) => { setT({ ...shown, title: words?.title ?? t.title, ...p }); setError(undefined) }

  /** The next day it falls on. With the same days as before it stays where it is, because it may have been put off. */
  const nextDay = (days: number[]) => {
    const now = old?.due ?? old?.plan
    if (now && String(old?.repeat?.days) === String(days)) return now
    const doneToday = old && live(d.tasks).some((x) => x.doneOn === today && seriesOf(x) === seriesOf(old))
    return firstOn(days, doneToday ? addDays(today, 1) : today)
  }
  const setMode = (mode: string) => decide({
    repeat: mode === 'once' ? undefined
      : mode === 'every' ? { every: 3, until: repeat?.until }
      : { days: [weekday(shown.due ?? shown.plan ?? today)], until: repeat?.until },
  })
  const change = (p: Repeat) => decide({ repeat: { ...repeat, ...p } })

  /** Returns the saved task, or nothing if it has no name yet. */
  const settled = useRef(false)
  const save = (): Task | undefined => {
    const title = (words?.title ?? t.title)?.trim()
    if (!title) return void setError({ at: 'title', text: 'Give it a name first.' })
    // An exam has a date, not a day to do it on.
    let when: Partial<Task> = isExam ? { repeat, plan: old?.plan } : { repeat }
    if (repeat?.days) {
      if (!repeat.days.length) return void setError({ at: 'repeat', text: 'Pick at least one day.' })
      const on = nextDay(repeat.days)
      if (repeat.until && repeat.until < on) return void setError({ at: 'repeat', text: `The last day is before the first one, ${relativeDay(on, today)}.` })
      when = { repeat, ...(dueOnDays ? { due: on, plan: old?.due === on ? shown.plan : undefined } : { due: undefined, plan: on }) }
    } else if (repeat) when = { repeat, due: undefined, plan: shown.plan ?? today }
    settled.current = true
    const id = put('tasks', { ...shown, ...when, title, kind: isUni ? t.kind : 'task', courseId: isUni ? t.courseId || undefined : undefined })
    return db.get().tasks.find((x) => x.id === id)
  }
  const saveAndClose = () => {
    const saved = save()
    if (!saved) return
    const ahead = saved.kind === 'exam' && saved.due && saved.due > addDays(today, 1)
    if (ahead && !old) toast('Exam added', { label: 'Plan revision', run: () => open({ type: 'revision', examId: saved.id }) })
    else if (ahead && saved.due !== old?.due && sessionsOf(db.get(), saved.id).some((x) => !x.doneOn)) toast('Exam moved', { label: 'Move the sessions', run: () => spreadAgain(saved, today) })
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

  const planned = shown.plan ?? (repeat ? today : undefined)
  const upcoming = isUni && t.courseId && !shown.due && !isExam ? nextClass(d, t.courseId, today, 24 * 60) : undefined

  return (
    <SheetFrame title={old ? 'Edit task' : 'New'} action="Save" onSubmit={saveAndClose} still={still}>
      {!old && <NewKind kind="task" title={t.title} onLeave={() => { settled.current = true }} />}
      <div className="field">
        <Field label="What needs doing?" hint={error?.at === 'title' ? error.text : undefined}>
          <input autoFocus={!old} value={t.title ?? ''} aria-invalid={error?.at === 'title'} enterKeyHint="done"
            onChange={(e) => { set({ title: e.target.value }); setError(undefined) }} />
        </Field>
        {!old && !error && (
          <p className="understood" role="status">
            {words
              ? <><span>{understood(words, isDeadline, today)}</span><button type="button" className="text-button" onClick={() => setAsWritten(true)}>Keep as written</button></>
              : !t.title && 'You can write it all at once: Dishes every Mon and Fri'}
          </p>
        )}
      </div>
      {areas.length > 0 && (
        <div className="field">
          <span className="field-label">Type</span>
          <Choice label="Type" value={t.areaId ?? ''} onChange={(areaId) => set({ areaId, kind: areaId === 'uni' && t.kind === 'task' && !old ? 'homework' : t.kind })}
            options={areas.map((a) => ({ value: a.id, label: a.name }))} />
          {isUni && <Choice label="Kind" value={t.kind ?? 'task'} options={KINDS} onChange={(kind) => set({ kind })} />}
        </div>
      )}
      {isUni && courses.length > 0 && (
        <Field label="Course">
          <select value={t.courseId ?? ''} onChange={(e) => set({ courseId: e.target.value })}>
            <option value="">None</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
      )}
      {!isExam && (
        <div className="field">
          <span className="field-label">How often</span>
          <Choice label="How often" value={!repeat ? 'once' : repeat.every ? 'every' : 'days'} onChange={setMode}
            options={[{ value: 'once', label: 'Once' }, { value: 'days', label: 'Chosen days' }, { value: 'every', label: 'Every few days' }]} />
        </div>
      )}
      {repeat?.days && (
        <div className="field">
          <span className="field-label">{dueOnDays ? 'Due on' : 'Repeats on'}</span>
          <DayPicker value={repeat.days} onChange={(days) => change({ days })} />
          {!!repeat.days.length && <p className="hint">{capital(daysLabel(repeat.days))}. Next is {relativeDay(nextDay(repeat.days), today)}.</p>}
        </div>
      )}
      {repeat?.every && (
        <div className="field">
          <Stepper label="Every" value={repeat.every} step={1} min={2} max={365} unit={(n) => `${n} days`} onChange={(every) => change({ every })} />
          <p className="hint">Counted from the last time you did it.</p>
        </div>
      )}
      {!repeat?.days && !isExam && (
        <div className="field">
          <span className="field-label">{repeat ? 'Next on' : 'Do it on'}</span>
          <Choice label="Do it on" value={planned === today ? 'today' : planned === addDays(today, 1) ? 'tomorrow' : planned ? 'other' : 'none'}
            onChange={(v) => decide({ plan: v === 'today' ? today : v === 'tomorrow' ? addDays(today, 1) : v === 'other' ? planned ?? addDays(today, 2) : undefined })}
            options={[...(repeat ? [] : [{ value: 'none', label: 'Not set' }]), { value: 'today', label: 'Today' }, { value: 'tomorrow', label: 'Tomorrow' }, { value: 'other', label: 'Pick' }]} />
          {planned && planned !== today && planned !== addDays(today, 1) && (
            <input type="date" aria-label="Date to do it" value={planned} onChange={(e) => decide({ plan: e.target.value || undefined })} />
          )}
          {planned && planned >= today && <LoadHint date={planned} except={old?.id} />}
        </div>
      )}
      {repeat ? (
        <Field label="Last day"><DateInput none="No end" value={repeat.until} onChange={(until) => change({ until })} /></Field>
      ) : (
        <div className="field">
          <Field label={isExam ? 'Date' : 'Deadline'}>
            <DateInput none={isExam ? 'Not known yet' : 'No deadline'} value={shown.due} onChange={(due) => decide({ due })} />
          </Field>
          {upcoming && <button type="button" className="button button-quiet button-small" onClick={() => decide({ due: upcoming.date })}>Before the next class, {relativeDay(upcoming.date, today)}</button>}
        </div>
      )}
      {error?.at === 'repeat' && <p className="error" role="alert">{error.text}</p>}
      {more ? (
        <>
          <Stepper label="Time needed" value={shown.minutes} step={15} empty="Not set" unit={duration} onChange={(minutes) => decide({ minutes })} />
          <Field label="Smallest first step" hint="Something you could do in two minutes, like opening the book on the right page.">
            <input value={t.firstStep ?? ''} onChange={(e) => set({ firstStep: e.target.value || undefined })} />
          </Field>
        </>
      ) : (
        <button type="button" className="button button-quiet" onClick={() => setMore(true)}>Add time or a first step</button>
      )}
      {old && (
        <div className="sheet-foot">
          {isExam && t.due && t.due > today
            ? <button type="button" className="button button-quiet" onClick={() => saveAndOpen((examId) => ({ type: 'revision', examId }))}>{revisionProgress(d, old) ? 'See revision' : 'Plan revision'}</button>
            : <button type="button" className="button button-quiet" onClick={() => saveAndOpen((taskId) => ({ type: 'focus', taskId }))}><Play size={18} />Focus on this</button>}
          {old.repeat && !old.doneOn && <button type="button" className="text-button" onClick={() => { settled.current = true; skip(old, today); close() }}>Skip this time</button>}
          <button type="button" className="text-button" onClick={() => { settled.current = true; removeWithUndo('tasks', old.id, `"${old.title}"`); close() }}>Delete task</button>
        </div>
      )}
    </SheetFrame>
  )
}

function understood(w: Words, isDeadline: boolean, today: string) {
  const day = w.date && relativeDay(w.date, today)
  const text = [day && (isDeadline ? `due ${day}` : day), w.days && repeatLabel(w, today), w.minutes && duration(w.minutes)].filter(Boolean).join(', ')
  return capital(text)
}
