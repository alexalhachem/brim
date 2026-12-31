import { Choice } from '../ui/parts'
import { open } from '../ui/ui'

/** The two things that can be added. What was typed moves along. */
export function NewKind({ kind, title, onLeave }: { kind: 'task' | 'habit'; title?: string; onLeave?: () => void }) {
  return (
    <div className="field">
      <Choice label="What to add" value={kind} options={[{ value: 'task', label: 'Task' }, { value: 'habit', label: 'Habit' }]}
        onChange={(type) => {
          if (type === kind) return
          onLeave?.()
          open({ type, preset: { title }, still: true })
        }} />
      <p className="hint">{kind === 'task' ? 'Something to get done, once or on chosen days.' : 'Something you want to keep doing, for you.'}</p>
    </div>
  )
}
