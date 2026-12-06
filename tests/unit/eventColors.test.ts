import { describe, expect, it } from 'vitest'
import type { CalendarDto, OccurrenceDto, PersonDto } from '../../src/shared/types'
import { occurrenceColors, stripedFill, textOn } from '../../src/shared/eventColors'

const person = (id: string, color: string): PersonDto => ({ id, name: id, color, role: 'child', sortOrder: 0, avatarUrl: null })
const peopleById = new Map([
  ['red', person('red', '#E5484D')],
  ['blue', person('blue', '#3E63DD')],
  ['alsoRed', person('alsoRed', '#E5484D')],
  ['yellow', person('yellow', '#FFE629')]
])
const calendarsById = new Map([['cal', { id: 'cal', color: '#12A594' } as CalendarDto]])
const occ = (personIds: string[]): OccurrenceDto => ({ calendarId: 'cal', personIds }) as OccurrenceDto

describe('event colors', () => {
  it('uses every assigned person, in order, without repeats', () => {
    expect(occurrenceColors(occ(['blue', 'red', 'alsoRed']), peopleById, calendarsById)).toEqual(['#3E63DD', '#E5484D'])
  })

  it("falls back to the calendar's color when nobody (known) is assigned", () => {
    expect(occurrenceColors(occ([]), peopleById, calendarsById)).toEqual(['#12A594'])
    expect(occurrenceColors(occ(['gone']), peopleById, calendarsById)).toEqual(['#12A594'])
  })

  it('one color is a solid fill with readable text', () => {
    expect(stripedFill(['#3E63DD'])).toEqual({ background: '#3E63DD', color: textOn('#3E63DD') })
  })

  it('two colors: solid stripes that blend across the middle', () => {
    expect(stripedFill(['#E5484D', '#3E63DD']).background).toBe(
      'linear-gradient(90deg, #E5484D 0%, #E5484D 37.5%, #3E63DD 62.5%, #3E63DD 100%)'
    )
  })

  it('three colors: equal stripes, each blending into the next', () => {
    expect(stripedFill(['#E5484D', '#3E63DD', '#12A594']).background).toBe(
      'linear-gradient(90deg, #E5484D 0%, #E5484D 25%, #3E63DD 41.67%, #3E63DD 58.33%, #12A594 75%, #12A594 100%)'
    )
  })

  it('mixed light and dark stripes get white text with a shadow', () => {
    const fill = stripedFill(['#FFE629', '#3E63DD'])
    expect(fill.color).toBe('#ffffff')
    expect(fill.textShadow).toBeTruthy()
    expect(stripedFill(['#E5484D', '#3E63DD']).textShadow).toBeUndefined()
  })
})
