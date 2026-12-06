import { useState } from 'react'
import { DateTime } from 'luxon'
import { inAllDayBand } from '@shared/calendarLayout'
import { useSettings } from '../../api/hooks'
import { useUi, ZONE } from '../../stores/uiStore'
import { occurrenceColors, stripedFill } from '../../lib/colors'
import { RepeatIcon } from '../../components/icons'
import { useCalendarData, useViewRange } from './useCalendarData'
import { TimeGrid } from './TimeGrid'
import { MealsDialog, MealStrip, useMealsForRange } from '../meals/Meals'

export function DayView() {
  const range = useViewRange()
  const { byDay, peopleById, calendarsById } = useCalendarData(range)
  const { data: settings } = useSettings()
  const focusedDate = useUi((s) => s.focusedDate)
  const openCreate = useUi((s) => s.openCreate)
  const openEdit = useUi((s) => s.openEdit)
  const timeFormat = settings?.timeFormat ?? '12h'
  const allDay = (byDay.get(focusedDate) ?? []).filter(inAllDayBand)
  const day = DateTime.fromISO(focusedDate, { zone: ZONE })
  const mealsByDay = useMealsForRange(range)
  const [mealDate, setMealDate] = useState<string | null>(null)

  return (
    <div className="mx-auto flex h-full w-full max-w-5xl flex-col px-6 pb-6">
      <div className="animate-rise mb-3">
        <div className="font-display text-5xl">{day.toFormat('cccc')}</div>
        <div className="mt-1 text-xl font-bold text-ink-soft">{day.toFormat('LLLL d, yyyy')}</div>
      </div>
      <div className="animate-rise mb-3">
        <MealStrip date={focusedDate} meals={mealsByDay.get(focusedDate) ?? []} onOpen={setMealDate} compact={false} />
      </div>
      <MealsDialog
        date={mealDate}
        meals={mealDate ? (mealsByDay.get(mealDate) ?? []) : []}
        onClose={() => setMealDate(null)}
      />

      {allDay.length > 0 && (
        <div className="animate-rise mb-3 flex items-start gap-2">
          <span className="w-14 shrink-0 pt-3 text-right text-xs font-extrabold uppercase text-ink-faint">All day</span>
          <div className="flex min-w-0 flex-1 flex-wrap gap-2">
            {allDay.map((occ) => (
              <button
                key={occ.key}
                type="button"
                data-day-event
                onClick={() => openEdit(occ)}
                className="pressable flex min-h-11 min-w-0 max-w-full items-center gap-2 rounded-xl px-4 text-lg font-bold shadow-card"
                style={stripedFill(occurrenceColors(occ, peopleById, calendarsById))}
              >
                <span className="truncate">{occ.title}</span>
                {occ.isRecurring && <RepeatIcon size={14} className="shrink-0 opacity-70" />}
              </button>
            ))}
          </div>
        </div>
      )}

      <TimeGrid
        days={[focusedDate]}
        byDay={byDay}
        peopleById={peopleById}
        calendarsById={calendarsById}
        timeFormat={timeFormat}
        onCreate={openCreate}
        onEdit={openEdit}
      />
    </div>
  )
}
