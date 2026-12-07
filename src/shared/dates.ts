import { DateTime } from 'luxon'

/** Canonical UTC ISO format used everywhere in the app (no milliseconds). */
export function isoUtc(dt: DateTime): string {
  const s = dt.toUTC().toISO({ suppressMilliseconds: true })
  if (!s) throw new Error('Invalid DateTime')
  return s
}

export function fromIso(iso: string): DateTime {
  return DateTime.fromISO(iso, { zone: 'utc' })
}

/** ISO calendar date (YYYY-MM-DD) in the given zone */
export function localDateKey(iso: string, zone: string): string {
  return DateTime.fromISO(iso, { zone: 'utc' }).setZone(zone).toISODate()!
}

export interface DateRange {
  /** inclusive, UTC ISO */
  start: string
  /** exclusive, UTC ISO */
  end: string
}

/** The week containing `dateIso` (a YYYY-MM-DD in the device zone). */
export function weekRange(dateIso: string, zone: string, weekStartsOn: 0 | 1): DateRange {
  const d = DateTime.fromISO(dateIso, { zone }).startOf('day')
  // luxon weekday: 1 = Monday .. 7 = Sunday
  const target = weekStartsOn === 0 ? 7 : 1
  let start = d
  while (start.weekday !== target) start = start.minus({ days: 1 })
  return { start: isoUtc(start), end: isoUtc(start.plus({ days: 7 })) }
}

export function dayRange(dateIso: string, zone: string): DateRange {
  const d = DateTime.fromISO(dateIso, { zone }).startOf('day')
  return { start: isoUtc(d), end: isoUtc(d.plus({ days: 1 })) }
}

/**
 * Grid for a month view: starts on the week boundary at/before the 1st and runs
 * only as many whole weeks as the month needs (4–6), so no row is wasted.
 */
export function monthGridRange(dateIso: string, zone: string, weekStartsOn: 0 | 1): DateRange {
  const first = DateTime.fromISO(dateIso, { zone }).startOf('month')
  const { start } = weekRange(first.toISODate()!, zone, weekStartsOn)
  const gridStart = DateTime.fromISO(start, { zone: 'utc' }).setZone(zone)
  // calendar days from the grid's start through the month's last day (round: DST days aren't 24h)
  const span = Math.round(first.plus({ months: 1 }).diff(gridStart, 'days').days)
  return { start: isoUtc(gridStart), end: isoUtc(gridStart.plus({ weeks: Math.ceil(span / 7) })) }
}

export function agendaRange(dateIso: string, zone: string, days = 14): DateRange {
  const d = DateTime.fromISO(dateIso, { zone }).startOf('day')
  return { start: isoUtc(d), end: isoUtc(d.plus({ days })) }
}

export function eachDay(range: DateRange, zone: string): DateTime[] {
  const out: DateTime[] = []
  let cur = DateTime.fromISO(range.start, { zone: 'utc' }).setZone(zone)
  const end = DateTime.fromISO(range.end, { zone: 'utc' }).setZone(zone)
  while (cur < end) {
    out.push(cur)
    cur = cur.plus({ days: 1 })
  }
  return out
}
