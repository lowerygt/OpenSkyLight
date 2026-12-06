import type { CalendarDto, OccurrenceDto, PersonDto } from './types'

export const FALLBACK_COLOR = '#8a8378'

/** Readable text color (dark ink or white) on a solid background. */
export function textOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  if (!m) return '#fff'
  const n = parseInt(m[1], 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  const luminance = 0.299 * r + 0.587 * g + 0.114 * b
  return luminance > 165 ? '#34302a' : '#ffffff'
}

/** Every assigned person's color (in assignment order, no repeats), else the calendar's. */
export function occurrenceColors(
  occ: OccurrenceDto,
  peopleById: Map<string, PersonDto>,
  calendarsById: Map<string, CalendarDto>
): string[] {
  const colors: string[] = []
  for (const pid of occ.personIds) {
    const color = peopleById.get(pid)?.color
    if (color && !colors.includes(color)) colors.push(color)
  }
  return colors.length > 0 ? colors : [calendarsById.get(occ.calendarId)?.color ?? FALLBACK_COLOR]
}

/** Share of each stripe given to blending into its neighbor (the rest is solid). */
const BLEND = 0.5

/**
 * Fill for an event pill: one color is solid; several become side-by-side
 * stripes, each solid in its middle and blending smoothly into the next.
 * Text is ink or white per textOn; when the colors disagree, white with a
 * soft shadow stays readable across all of them.
 */
export function stripedFill(colors: string[]): { background: string; color: string; textShadow?: string } {
  if (colors.length === 0) colors = [FALLBACK_COLOR]
  const inks = new Set(colors.map(textOn))
  const text = inks.size === 1 ? { color: [...inks][0] } : { color: '#ffffff', textShadow: '0 1px 2px rgba(0,0,0,0.45)' }
  if (colors.length === 1) return { background: colors[0], ...text }

  const n = colors.length
  const half = BLEND / n / 2
  const pct = (x: number): string => `${+(x * 100).toFixed(2)}%`
  const stops = colors.flatMap((c, i) => {
    const from = i === 0 ? 0 : i / n + half
    const to = i === n - 1 ? 1 : (i + 1) / n - half
    return [`${c} ${pct(from)}`, `${c} ${pct(to)}`]
  })
  return { background: `linear-gradient(90deg, ${stops.join(', ')})`, ...text }
}

export function visibleWithFilters(occ: OccurrenceDto, hiddenPeople: string[]): boolean {
  if (occ.personIds.length === 0) return true
  return occ.personIds.some((id) => !hiddenPeople.includes(id))
}
