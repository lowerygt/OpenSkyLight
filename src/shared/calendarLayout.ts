import { DateTime } from 'luxon'
import type { OccurrenceDto } from './types'

/**
 * The local calendar days an occurrence touches, as ISO dates (inclusive).
 * An event ending exactly at midnight doesn't touch the next day, so a
 * one-day all-day event (00:00 → next 00:00) is a single day.
 */
export function occurrenceDays(occ: Pick<OccurrenceDto, 'start' | 'end'>, zone: string): { first: string; last: string } {
  const start = DateTime.fromISO(occ.start, { zone: 'utc' }).setZone(zone)
  let end = DateTime.fromISO(occ.end, { zone: 'utc' }).setZone(zone)
  if (end > start) end = end.minus({ milliseconds: 1 })
  return { first: start.toISODate()!, last: end.startOf('day').toISODate()! }
}

export function isMultiDay(occ: Pick<OccurrenceDto, 'start' | 'end'>, zone: string): boolean {
  const { first, last } = occurrenceDays(occ, zone)
  return first !== last
}

/**
 * Day and week views split events between the all-day band at the top and the
 * time grid: all-day events, and timed ones lasting a day or more, go in the band;
 * shorter timed events (including overnight ones) are drawn on the grid.
 */
export function inAllDayBand(occ: Pick<OccurrenceDto, 'start' | 'end' | 'allDay'>): boolean {
  return occ.allDay || Date.parse(occ.end) - Date.parse(occ.start) >= 24 * 60 * 60 * 1000
}

/** One event's piece within a row of consecutive days (a month-grid week, or the week view). */
export interface RowSegment<T> {
  item: T
  /** first and last column the piece covers, 0-based, inclusive */
  startCol: number
  endCol: number
  /** row inside the day cells, 0 = top */
  lane: number
  /** the event carries on past this row's left/right edge */
  continuesBefore: boolean
  continuesAfter: boolean
}

/**
 * Lay events out across a row of days so each is one bar spanning the days it
 * touches. Bars are packed into the fewest lanes (greedy by start column, which
 * is optimal for intervals); within a start column, multi-day bars go first and
 * longest first, so they sit at the top, then all-day, then by start time.
 *
 * `days` are the row's ISO dates in order; items outside the row are dropped.
 */
export function layoutRow<T extends Pick<OccurrenceDto, 'start' | 'end' | 'allDay'>>(
  days: string[],
  items: T[],
  zone: string
): RowSegment<T>[] {
  if (days.length === 0) return []
  const rowFirst = days[0]
  const rowLast = days[days.length - 1]
  const col = (iso: string): number => days.indexOf(iso)

  const pieces = items.flatMap((item) => {
    const { first, last } = occurrenceDays(item, zone)
    if (last < rowFirst || first > rowLast) return []
    const startCol = first < rowFirst ? 0 : col(first)
    const endCol = last > rowLast ? days.length - 1 : col(last)
    if (startCol < 0 || endCol < 0) return []
    return [
      {
        item,
        startCol,
        endCol,
        multi: first !== last,
        continuesBefore: first < rowFirst,
        continuesAfter: last > rowLast
      }
    ]
  })

  pieces.sort(
    (a, b) =>
      a.startCol - b.startCol ||
      Number(b.multi) - Number(a.multi) ||
      b.endCol - b.startCol - (a.endCol - a.startCol) ||
      Number(b.item.allDay) - Number(a.item.allDay) ||
      (a.item.start < b.item.start ? -1 : a.item.start > b.item.start ? 1 : 0)
  )

  // laneEnds[lane] = last column taken in that lane so far
  const laneEnds: number[] = []
  return pieces.map((p) => {
    let lane = laneEnds.findIndex((end) => end < p.startCol)
    if (lane === -1) lane = laneEnds.length
    laneEnds[lane] = p.endCol
    return {
      item: p.item,
      startCol: p.startCol,
      endCol: p.endCol,
      lane,
      continuesBefore: p.continuesBefore,
      continuesAfter: p.continuesAfter
    }
  })
}

/** Presses on the time grid snap down to this many minutes. */
export const PRESS_SNAP_MINUTES = 15
/** New events from a press are this long, so the latest a press can start one is 23:00. */
export const PRESS_EVENT_MINUTES = 60

/**
 * The start time (minutes from midnight) for a new event made by pressing the
 * time grid `offsetPx` below midnight: snapped down to the quarter hour, and
 * early enough that the default hour-long event stays within the day.
 */
export function pressStartMinutes(offsetPx: number, hourPx: number): number {
  // round away float noise first: a press right on 6:00 can compute as 359.99999…, which must not snap to 5:45
  const raw = Math.round((Math.max(0, offsetPx) / hourPx) * 60 * 1000) / 1000
  const snapped = Math.floor(raw / PRESS_SNAP_MINUTES) * PRESS_SNAP_MINUTES
  return Math.min(snapped, 24 * 60 - PRESS_EVENT_MINUTES)
}

/** A timed event's place in the day view: its column within its group of overlapping events. */
export interface DayColumn<T> {
  item: T
  /** minutes from local midnight, clipped to the day */
  startMin: number
  endMin: number
  col: number
  cols: number
}

/**
 * Side-by-side layout for one day's timed events: events that overlap in time
 * share the width (each group of overlapping events splits it evenly); an event
 * that overlaps nothing gets the full width. Times are clipped to `dayIso`, so an
 * event crossing midnight shows its part of this day.
 */
export function layoutDayColumns<T extends Pick<OccurrenceDto, 'start' | 'end'>>(
  dayIso: string,
  items: T[],
  zone: string
): DayColumn<T>[] {
  const dayStart = DateTime.fromISO(dayIso, { zone }).startOf('day')
  const dayEnd = dayStart.plus({ days: 1 })
  const minutesInto = (dt: DateTime): number =>
    dt <= dayStart ? 0 : dt >= dayEnd ? 24 * 60 : dt.hour * 60 + dt.minute

  const timed = items
    .map((item) => {
      const s = DateTime.fromISO(item.start, { zone: 'utc' }).setZone(zone)
      const e = DateTime.fromISO(item.end, { zone: 'utc' }).setZone(zone)
      return { item, startMin: minutesInto(s), endMin: Math.max(minutesInto(e), minutesInto(s)) }
    })
    .sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin)

  const out: DayColumn<T>[] = []
  let group: DayColumn<T>[] = []
  let colEnds: number[] = []
  let groupEnd = -1
  const closeGroup = (): void => {
    for (const g of group) g.cols = colEnds.length
    out.push(...group)
    group = []
    colEnds = []
  }
  for (const t of timed) {
    // zero-length events still take a sliver of time so they can't overlap everything after them
    const end = Math.max(t.endMin, t.startMin + 1)
    if (t.startMin >= groupEnd) closeGroup()
    let col = colEnds.findIndex((e) => e <= t.startMin)
    if (col === -1) col = colEnds.length
    colEnds[col] = end
    groupEnd = Math.max(groupEnd, end)
    group.push({ ...t, col, cols: 0 })
  }
  closeGroup()
  return out
}

/** Agenda column key for events that belong to none of the people shown. */
export const UNASSIGNED_COLUMN = ''

/**
 * Splits one day's events into Agenda columns, one per shown person (in the
 * order given). An event for several people appears in each of their columns;
 * one that matches no shown person goes under UNASSIGNED_COLUMN. Event order
 * within a column is kept.
 */
export function splitByPerson<T extends Pick<OccurrenceDto, 'personIds'>>(
  occs: T[],
  personIds: string[]
): Map<string, T[]> {
  const columns = new Map<string, T[]>(personIds.map((id) => [id, []]))
  for (const occ of occs) {
    const mine = occ.personIds.filter((id) => columns.has(id))
    if (mine.length === 0) {
      const rest = columns.get(UNASSIGNED_COLUMN) ?? []
      rest.push(occ)
      columns.set(UNASSIGNED_COLUMN, rest)
    }
    for (const id of mine) columns.get(id)!.push(occ)
  }
  return columns
}

/**
 * The hour a day or week time grid opens scrolled to: an hour before the
 * current one when the view shows today (so the "now" line sits near the top
 * with a little context above it), otherwise `defaultHour`.
 */
export function initialScrollHour(nowMinutes: number | null, defaultHour: number): number {
  if (nowMinutes === null) return defaultHour
  return Math.max(0, Math.floor(nowMinutes / 60) - 1)
}
