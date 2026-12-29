export type Sky = 'dawn' | 'day' | 'dusk' | 'night'

/** The sky follows the real time of day. */
export function skyAt(now: Date): Sky {
  const h = now.getHours()
  if (h >= 5 && h < 10) return 'dawn'
  if (h >= 10 && h < 17) return 'day'
  if (h >= 17 && h < 21) return 'dusk'
  return 'night'
}
