import { useRef } from 'react'
import { toDateString } from '../data/dates'
import { db, readDB, saveSettings } from '../data/store'
import { Field, SheetFrame } from '../ui/parts'
import { close, toast } from '../ui/ui'

async function exportBackup() {
  const file = new File([JSON.stringify(db.get())], `brim-${toDateString(new Date())}.json`, { type: 'application/json' })
  // On iPhone the share menu offers "Save to Files".
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }) } catch { /* Cancelled. */ }
    return
  }
  const url = URL.createObjectURL(file)
  Object.assign(document.createElement('a'), { href: url, download: file.name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export function SettingsSheet() {
  const { settings } = db.use()
  const input = useRef<HTMLInputElement>(null)
  const restoreFrom = async (file?: File) => {
    if (!file) return
    const next = readDB(await file.text())
    if (!next) return toast('That file is not a Brim backup. Nothing was changed.')
    const before = db.get()
    db.set(next)
    close()
    toast('Backup restored', { label: 'Undo', run: () => db.set(before) })
  }
  return (
    <SheetFrame title="Settings">
      <Field label="Sky">
        <select value={settings.sky} onChange={(e) => saveSettings({ sky: e.target.value as typeof settings.sky })}>
          <option value="auto">Follow the time of day</option>
          <option value="dawn">Morning</option>
          <option value="day">Midday</option>
          <option value="dusk">Evening</option>
          <option value="night">Night</option>
        </select>
      </Field>
      <label className="switch"><span>Sound when you finish something</span>
        <input type="checkbox" role="switch" checked={settings.sound} onChange={(e) => saveSettings({ sound: e.target.checked })} />
      </label>
      <section>
        <h3>Your data</h3>
        <p className="hint">Everything stays on this device. Nobody else can see it, and nobody else can recover it, so save a backup now and then.</p>
        {import.meta.env.MODE === 'demo' ? <p className="hint">Backups are switched off in this preview.</p> : <div className="now-actions">
          <button type="button" className="button button-quiet" onClick={() => void exportBackup()}>Save a backup</button>
          <button type="button" className="button button-quiet" onClick={() => input.current?.click()}>Restore a backup</button>
          <input ref={input} type="file" accept="application/json,.json" hidden onChange={(e) => { void restoreFrom(e.target.files?.[0]); e.target.value = '' }} />
        </div>}
      </section>
    </SheetFrame>
  )
}
