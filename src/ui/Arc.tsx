import { useEffect, useRef } from 'react'

const W = 340
const H = 156
const RX = 160
const RY = 136
const BASE = 146
const LENGTH = 100

const point = (v: number) => {
  const a = Math.PI * (1 - v)
  return [W / 2 + Math.cos(a) * RX, BASE - Math.sin(a) * RY]
}

/** The path as many short steps, so the drawn length and the sun always agree. */
const PATH = Array.from({ length: 121 }, (_, i) => `${i ? 'L' : 'M'}${point(i / 120).map((n) => n.toFixed(2)).join(' ')}`).join('')

/** The sun's path over the horizon. It moves forward each time something is finished. */
export function Arc({ value, label, stops = 0 }: { value: number; label: string; stops?: number }) {
  const sun = useRef<SVGGElement>(null)
  const line = useRef<SVGPathElement>(null)
  const pulse = useRef<SVGCircleElement>(null)
  const at = useRef(value)

  useEffect(() => {
    const total = line.current?.getTotalLength() ?? LENGTH
    const draw = (v: number) => {
      const c = Math.min(1, Math.max(0, v))
      const [x, y] = point(c)
      sun.current?.setAttribute('transform', `translate(${x} ${y})`)
      // Distance along the ellipse is not proportional to the angle, so measure it.
      let d = 0
      for (let i = 1, p = point(0); i <= 60; i++) {
        const q = point((c * i) / 60)
        d += Math.hypot(q[0] - p[0], q[1] - p[1])
        p = q
      }
      line.current?.setAttribute('stroke-dasharray', `${d} ${total * 2}`)
    }
    const from = at.current
    if (from === value || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      at.current = value
      return draw(value)
    }
    if (value > from) pulse.current?.animate([{ r: 9, opacity: 0.8 }, { r: 44, opacity: 0 }], { duration: 1100, delay: 250, easing: 'cubic-bezier(.16,1,.3,1)' })
    const began = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, Math.max(0, now - began) / 1000)
      const eased = 1 - (1 - t) ** 4
      at.current = from + (value - from) * eased
      draw(at.current)
      if (t < 1) frame = requestAnimationFrame(step)
      else at.current = value
    })
    return () => cancelAnimationFrame(frame)
  }, [value])

  return (
    <svg className="arc" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <defs>
        <radialGradient id="sunlight">
          <stop offset="0" stopColor="var(--sun)" stopOpacity="0.95" />
          <stop offset="0.35" stopColor="var(--glow)" stopOpacity="0.55" />
          <stop offset="1" stopColor="var(--glow)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path className="arc-track" d={PATH} />
      <path className="arc-line" ref={line} d={PATH} />
      {/* One stop for each thing to do. Beyond fifteen they would only be noise. */}
      {stops > 1 && stops <= 15 && Array.from({ length: stops - 1 }, (_, i) => {
        const [cx, cy] = point((i + 1) / stops)
        return <circle key={`${stops}-${i}`} className="arc-stop" cx={cx} cy={cy} r="2.4" />
      })}
      <g ref={sun}>
        <circle r="30" fill="url(#sunlight)" />
        <circle ref={pulse} className="arc-pulse" r="9" />
        <circle className="arc-sun" r="8.5" />
      </g>
    </svg>
  )
}
