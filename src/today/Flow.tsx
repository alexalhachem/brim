import { useEffect, useRef, type CSSProperties } from 'react'
import { flowOn } from '../data/plan'
import { db } from '../data/store'
import { SheetFrame } from '../ui/parts'
import { open, useToday } from '../ui/ui'

const WORDS = [[0.9, 'Deep flow'], [0.8, 'Strong flow'], [0.5, 'Steady flow'], [0.1, 'Finding flow'], [0, 'Still water']] as const
export const flowWord = (level: number) => WORDS.find(([from]) => level >= from)![1]

/** Each wave has its own length and pace, so together they never repeat. `from` is the level at which it appears. */
const WAVES = [
  { length: 168, y: 0, height: 9, seconds: 11, from: -1 },
  { length: 196, y: 10, height: 7, seconds: 16, from: 0.15 },
  { length: 148, y: 19, height: 5, seconds: 12, from: 0.45 },
  { length: 224, y: 27, height: 5, seconds: 22, from: 0.7 },
]
const HEIGHT = 66
const WIDTH = 1500

/** Crests are narrower than troughs, as on real water. The lines spread as they appear, so they never tangle. */
function wave({ length, y, height }: (typeof WAVES)[number], strength: number) {
  const top = 28 - 14 * Math.min(1, strength * 1.4)
  const spread = y * Math.min(1, 0.6 + strength * 0.4)
  let d = ''
  for (let x = 0; x <= WIDTH; x += 5) {
    const a = (x / length) * Math.PI * 2
    d += `${x ? 'L' : 'M'}${x} ${(top + spread - strength * height * (Math.sin(a) + Math.cos(a * 2) * -0.28)).toFixed(2)}`
  }
  return d
}

/** The water at the horizon. Flat when flow is gone, rolling when it is deep. Finishing something sends a swell through it. */
function Water({ level, finished }: { level: number; finished: number }) {
  const waves = useRef<(SVGSVGElement | null)[]>([])
  const at = useRef(level)
  const before = useRef(finished)

  useEffect(() => {
    const draw = (v: number, swell = 0) =>
      WAVES.forEach((w, i) => {
        const svg = waves.current[i]
        if (!svg) return
        svg.children[0].setAttribute('d', wave(w, v + swell))
        svg.style.opacity = String(Math.min(1, Math.max(0, (v + swell - w.from) * 5)) * (1 - i * 0.16))
      })
    const from = at.current
    const swell = finished > before.current ? 0.45 : 0
    before.current = finished
    if ((from === level && !swell) || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      at.current = level
      return draw(level)
    }
    const began = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, Math.max(0, now - began) / 2200)
      at.current = from + (level - from) * (1 - (1 - t) ** 3)
      draw(at.current, swell * Math.sin(Math.PI * Math.sqrt(t)) * (1 - t))
      if (t < 1) frame = requestAnimationFrame(step)
      else at.current = level
    })
    return () => cancelAnimationFrame(frame)
  }, [level, finished])

  return (
    <span className="water" aria-hidden="true">
      {WAVES.map((w, i) => (
        <svg key={w.length} ref={(e) => { waves.current[i] = e }} width={WIDTH} height={HEIGHT} style={{ '--length': `${-w.length}px`, animationDuration: `${w.seconds}s` } as CSSProperties}>
          <path />
        </svg>
      ))}
    </span>
  )
}

/** On Today, right where the sky meets the sea. */
export function Flow() {
  const { level, finishedToday } = flowOn(db.use(), useToday())
  const word = flowWord(level)
  return (
    <button type="button" className="flow" onClick={() => open({ type: 'flow' })}>
      <Water level={level} finished={finishedToday} />
      <span className="flow-word" key={word}>{word}</span>
    </button>
  )
}

/** What the level means and what moves it. */
export function FlowSheet() {
  const { level, full } = flowOn(db.use(), useToday())
  return (
    <SheetFrame title="Flow">
      <div className="lead">
        <h3>{flowWord(level)}</h3>
        <p className="hint">{full ? `${full} full ${full === 1 ? 'day' : 'days'} in the last two weeks` : 'No full day in the last two weeks yet'}</p>
      </div>
      <ul className="rows rows-plain">
        <li className="row"><div className="row-main"><p className="row-title">What lifts it</p><p className="row-meta">Everything you finish. Four things make a full day, or fewer on days with a lot of class. Long tasks and focus time count for more, habits and chores for two at most.</p></div></li>
        <li className="row"><div className="row-main"><p className="row-title">What lowers it</p><p className="row-meta">Quiet days. One a week barely matters, several do. Closing the day halves the cost, and a rough day costs nothing if you finish something.</p></div></li>
        <li className="row"><div className="row-main"><p className="row-title">Why it takes time</p><p className="row-meta">In studies, attention improved over about two weeks and habits took about two months. So deep flow takes two good weeks, and the longer you keep it up, the slower it fades.</p></div></li>
      </ul>
    </SheetFrame>
  )
}
