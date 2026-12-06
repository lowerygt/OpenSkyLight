import { useState } from 'react'
import { DateTime } from 'luxon'
import { eachDay } from '@shared/dates'
import { useSettings } from '../../api/hooks'
import { useUi, ZONE } from '../../stores/uiStore'
import { isToday } from '../../lib/format'
import { EventBar } from './EventBar'
import { inAllDayBand, layoutRow } from '@shared/calendarLayout'
import { TimeGrid, TIME_GUTTER_CLASS } from './TimeGrid'
import { useCalendarData, useViewRange } from './useCalendarData'
import { PlusIcon } from '../../components/icons'
import { MealsDialog, MealStrip, useMealsForRange } from '../meals/Meals'

export function WeekView() {
  const range = useViewRange()
  const { occurrences, byDay, peopleById, calendarsById } = useCalendarData(range)
  const { data: settings } = useSettings()
  const openCreate = useUi((s) => s.openCreate)
  const openEdit = useUi((s) => s.openEdit)
  const timeFormat = settings?.timeFormat ?? '12h'
  const days = eachDay(range, ZONE)
  const keys = days.map((d) => d.toISODate()!)
  const mealsByDay = useMealsForRange(range)
  const [mealDate, setMealDate] = useState<string | null>(null)
  // all-day (and day-or-longer) events are bars across the top; the rest go on the time grid
  const bars = layoutRow(keys, occurrences.filter(inAllDayBand), ZONE)

  // Headers, the all-day band and the meal strips are indented by the grid's
  // hour gutter so their seven columns line up with the grid's day columns.
  return (
    <div className="flex h-full flex-col px-6 pb-6">
      <div className={`grid grid-cols-7 ${TIME_GUTTER_CLASS} pb-2`}>
        {days.map((day, i) => {
          const key = keys[i]
          const today = isToday(key)
          return (
            <button
              key={key}
              type="button"
              data-week-head
              onClick={() => openCreate(key)}
              className="animate-rise pressable group flex items-baseline justify-center gap-2 rounded-xl px-2 py-1"
              style={{ animationDelay: `${i * 45}ms` }}
            >
              <span className={`text-sm font-extrabold uppercase ${today ? 'text-ember-deep' : 'text-ink-faint'}`}>
                {day.toFormat('ccc')}
              </span>
              <span
                className={`font-display text-3xl ${
                  today
                    ? 'flex h-11 w-11 items-center justify-center self-center rounded-full bg-ember leading-none text-white'
                    : 'text-ink'
                }`}
              >
                {day.day}
              </span>
              <PlusIcon size={16} className="text-ink-faint opacity-0 transition-opacity group-hover:opacity-100" />
            </button>
          )
        })}
      </div>

      {bars.length > 0 && (
        <div className={`animate-rise pointer-events-none grid grid-cols-7 gap-y-1.5 ${TIME_GUTTER_CLASS} pb-2`}>
          {bars.map((segment) => (
            <EventBar
              key={segment.item.key}
              segment={segment}
              peopleById={peopleById}
              calendarsById={calendarsById}
              onTap={openEdit}
              inset={3}
              className="min-h-9 rounded-lg py-1.5 text-sm shadow-card"
            />
          ))}
        </div>
      )}

      <TimeGrid
        columns={keys.map((key) => ({
          key,
          date: key,
          occurrences: byDay.get(key) ?? [],
          label: `Add an event on ${DateTime.fromISO(key, { zone: ZONE }).toFormat('cccc, LLLL d')}`
        }))}
        peopleById={peopleById}
        calendarsById={calendarsById}
        timeFormat={timeFormat}
        onCreate={openCreate}
        onEdit={openEdit}
        compact
      />

      <div className={`grid grid-cols-7 gap-x-1.5 ${TIME_GUTTER_CLASS} pt-2`}>
        {keys.map((key) => (
          <MealStrip key={key} date={key} meals={mealsByDay.get(key) ?? []} onOpen={setMealDate} />
        ))}
      </div>
      <MealsDialog date={mealDate} meals={mealDate ? (mealsByDay.get(mealDate) ?? []) : []} onClose={() => setMealDate(null)} />
    </div>
  )
}

export function dayLabel(dateIso: string): string {
  return DateTime.fromISO(dateIso, { zone: ZONE }).toFormat('cccc, LLLL d')
}
