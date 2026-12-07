import { describe, expect, it } from 'vitest'
import { DateTime } from 'luxon'
import { dayRange, eachDay, monthGridRange, weekRange } from '../../src/shared/dates'

const CHI = 'America/Chicago'

describe('weekRange', () => {
  it('starts on Sunday when weekStartsOn=0', () => {
    // 2026-06-10 is a Wednesday
    const r = weekRange('2026-06-10', CHI, 0)
    const start = DateTime.fromISO(r.start, { zone: 'utc' }).setZone(CHI)
    expect(start.toFormat('cccc yyyy-MM-dd')).toBe('Sunday 2026-06-07')
    expect(eachDay(r, CHI)).toHaveLength(7)
  })

  it('starts on Monday when weekStartsOn=1', () => {
    const r = weekRange('2026-06-10', CHI, 1)
    const start = DateTime.fromISO(r.start, { zone: 'utc' }).setZone(CHI)
    expect(start.toFormat('cccc yyyy-MM-dd')).toBe('Monday 2026-06-08')
  })

  it('is stable when the focused date is the week start itself', () => {
    const r = weekRange('2026-06-07', CHI, 0)
    const start = DateTime.fromISO(r.start, { zone: 'utc' }).setZone(CHI)
    expect(start.toISODate()).toBe('2026-06-07')
  })
})

describe('dayRange', () => {
  it('covers exactly one local day', () => {
    const r = dayRange('2026-06-10', CHI)
    expect(eachDay(r, CHI)).toHaveLength(1)
  })
})

describe('monthGridRange', () => {
  it('starts on the week boundary and uses only the weeks the month needs', () => {
    // June 2026: Mon 1st .. Tue 30th -> 5 Sunday-start weeks
    const days = eachDay(monthGridRange('2026-06-10', CHI, 0), CHI)
    expect(days).toHaveLength(35)
    expect(days[0].weekday).toBe(7) // Sunday
    expect(days[0].toISODate()).toBe('2026-05-31')
    expect(days.at(-1)!.toISODate()).toBe('2026-07-04')
  })

  it('grows to 6 weeks when the month spills over', () => {
    // August 2026: Sat 1st .. Mon 31st
    expect(eachDay(monthGridRange('2026-08-15', CHI, 0), CHI)).toHaveLength(42)
  })

  it('shrinks to 4 weeks for a February that fits exactly', () => {
    // February 2026 starts on Sunday and has 28 days
    expect(eachDay(monthGridRange('2026-02-10', CHI, 0), CHI)).toHaveLength(28)
  })

  it('counts weeks correctly across a DST change and with Monday starts', () => {
    // March 2026 (DST begins the 8th), Sunday start: Sun 1st .. Tue 31st -> 5 weeks
    expect(eachDay(monthGridRange('2026-03-10', CHI, 0), CHI)).toHaveLength(35)
    // November 2026 (DST ends the 1st), Monday start: Sun 1st -> grid starts Oct 26 -> 6 weeks
    expect(eachDay(monthGridRange('2026-11-10', CHI, 1), CHI)).toHaveLength(42)
  })
})
