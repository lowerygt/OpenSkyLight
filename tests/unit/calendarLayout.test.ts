import { describe, expect, it } from 'vitest'
import { DateTime } from 'luxon'
import { inAllDayBand, isMultiDay, layoutDayColumns, layoutRow, occurrenceDays, pressStartMinutes } from '../../src/shared/calendarLayout'

const Z = 'America/Chicago'
const at = (iso: string): string => DateTime.fromISO(iso, { zone: Z }).toUTC().toISO()!
const ev = (title: string, start: string, end: string, allDay = false) => ({ title, start: at(start), end: at(end), allDay })
// Sun 2026-12-06 .. Sat 2026-12-12
const WEEK = ['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12']

describe('occurrenceDays', () => {
  it('a one-day all-day event (midnight to midnight) is one day', () => {
    expect(occurrenceDays(ev('a', '2026-12-08T00:00', '2026-12-09T00:00', true), Z)).toEqual({ first: '2026-12-08', last: '2026-12-08' })
  })
  it('a three-day all-day event touches three days', () => {
    const e = ev('trip', '2026-12-08T00:00', '2026-12-11T00:00', true)
    expect(occurrenceDays(e, Z)).toEqual({ first: '2026-12-08', last: '2026-12-10' })
    expect(isMultiDay(e, Z)).toBe(true)
  })
  it('a timed event crossing midnight touches both days; one ending at midnight does not', () => {
    expect(isMultiDay(ev('late', '2026-12-08T22:00', '2026-12-09T01:00'), Z)).toBe(true)
    expect(isMultiDay(ev('eve', '2026-12-08T22:00', '2026-12-09T00:00'), Z)).toBe(false)
  })
})

describe('layoutRow', () => {
  it('one bar spans the days of a multi-day event', () => {
    const [seg] = layoutRow(WEEK, [ev('trip', '2026-12-08T00:00', '2026-12-11T00:00', true)], Z)
    expect(seg).toMatchObject({ startCol: 2, endCol: 4, lane: 0, continuesBefore: false, continuesAfter: false })
  })

  it('clips to the row and marks continuation', () => {
    const segs = layoutRow(WEEK, [ev('long', '2026-12-03T00:00', '2026-12-15T00:00', true)], Z)
    expect(segs[0]).toMatchObject({ startCol: 0, endCol: 6, continuesBefore: true, continuesAfter: true })
  })

  it('drops events outside the row', () => {
    expect(layoutRow(WEEK, [ev('next', '2026-12-14T09:00', '2026-12-14T10:00')], Z)).toEqual([])
  })

  it('multi-day bars take the top lane; single-day events fill around them without overlap', () => {
    const segs = layoutRow(
      WEEK,
      [
        ev('dentist', '2026-12-08T09:00', '2026-12-08T10:00'),
        ev('trip', '2026-12-08T00:00', '2026-12-10T00:00', true),
        ev('monday', '2026-12-07T09:00', '2026-12-07T10:00'),
        ev('thursday', '2026-12-10T09:00', '2026-12-10T10:00')
      ],
      Z
    )
    const by = Object.fromEntries(segs.map((s) => [s.item.title, s]))
    expect(by.trip).toMatchObject({ startCol: 2, endCol: 3, lane: 0 })
    expect(by.dentist.lane).toBe(1) // under the trip on Tuesday
    expect(by.monday.lane).toBe(0) // nothing above it on Monday
    expect(by.thursday.lane).toBe(0) // the trip ended Wednesday
    // no two pieces share a lane on the same day
    for (let c = 0; c < 7; c++) {
      const lanes = segs.filter((s) => s.startCol <= c && c <= s.endCol).map((s) => s.lane)
      expect(new Set(lanes).size).toBe(lanes.length)
    }
  })
})

describe('layoutDayColumns', () => {
  const DAY = '2026-12-08'
  it('non-overlapping events each get the full width', () => {
    const cols = layoutDayColumns(DAY, [ev('a', `${DAY}T09:00`, `${DAY}T10:00`), ev('b', `${DAY}T10:00`, `${DAY}T11:00`)], Z)
    expect(cols.map((c) => [c.item.title, c.startMin, c.endMin, c.col, c.cols])).toEqual([
      ['a', 540, 600, 0, 1],
      ['b', 600, 660, 0, 1]
    ])
  })

  it('overlapping events share the width; a later free slot reuses a column', () => {
    const cols = layoutDayColumns(
      DAY,
      [
        ev('long', `${DAY}T09:00`, `${DAY}T12:00`),
        ev('mid', `${DAY}T09:30`, `${DAY}T10:30`),
        ev('late', `${DAY}T11:00`, `${DAY}T11:30`),
        ev('after', `${DAY}T13:00`, `${DAY}T14:00`)
      ],
      Z
    )
    const by = Object.fromEntries(cols.map((c) => [c.item.title, c]))
    expect([by.long.col, by.long.cols]).toEqual([0, 2])
    expect([by.mid.col, by.mid.cols]).toEqual([1, 2])
    expect([by.late.col, by.late.cols]).toEqual([1, 2]) // reuses mid's column
    expect([by.after.col, by.after.cols]).toEqual([0, 1]) // a new group
  })

  it('clips events that cross midnight to this day', () => {
    const [before] = layoutDayColumns(DAY, [ev('x', '2026-12-07T22:00', `${DAY}T02:00`)], Z)
    expect([before.startMin, before.endMin]).toEqual([0, 120])
    const [after] = layoutDayColumns(DAY, [ev('y', `${DAY}T22:00`, '2026-12-09T02:00')], Z)
    expect([after.startMin, after.endMin]).toEqual([1320, 1440])
  })
})

describe('inAllDayBand', () => {
  it('all-day events and timed events of a day or more go in the band; shorter ones on the grid', () => {
    expect(inAllDayBand(ev('holiday', '2026-12-08T00:00', '2026-12-09T00:00', true))).toBe(true)
    expect(inAllDayBand(ev('conference', '2026-12-08T09:00', '2026-12-10T17:00'))).toBe(true)
    expect(inAllDayBand(ev('exactly a day', '2026-12-08T09:00', '2026-12-09T09:00'))).toBe(true)
    expect(inAllDayBand(ev('overnight', '2026-12-08T22:00', '2026-12-09T02:00'))).toBe(false)
    expect(inAllDayBand(ev('lunch', '2026-12-08T12:00', '2026-12-08T13:00'))).toBe(false)
  })
})

describe('pressStartMinutes', () => {
  const HOUR = 60 // px per hour, so 1px = 1 minute
  it('snaps a press down to the quarter hour it landed in', () => {
    expect(pressStartMinutes(14 * HOUR + 40, HOUR)).toBe(14 * 60 + 30) // 2:40 -> 2:30
    expect(pressStartMinutes(14 * HOUR + 44.9, HOUR)).toBe(14 * 60 + 30)
    expect(pressStartMinutes(14 * HOUR + 45, HOUR)).toBe(14 * 60 + 45)
    expect(pressStartMinutes(6 * 53.3, 53.3)).toBe(6 * 60) // a fractional hour height
  })
  it('stays inside the day', () => {
    expect(pressStartMinutes(-5, HOUR)).toBe(0)
    expect(pressStartMinutes(23 * HOUR + 50, HOUR)).toBe(23 * 60) // an hour-long event still ends by midnight
  })
})
