import { useEffect, useState } from 'react'
import { DateTime } from 'luxon'
import { eachDay } from '@shared/dates'
import { useUi, ZONE } from '../../stores/uiStore'
import { layoutRow } from '@shared/calendarLayout'
import { EventBar } from './EventBar'
import { isToday } from '../../lib/format'
import { useCalendarData, useViewRange } from './useCalendarData'

/** Event pill height (text-sm line 20px + py-0.5) and the gap between pills, in px. */
const PILL_PX = 24
const GAP_PX = 4

/** Where events start below a cell's top: p-1.5 (6) + date circle h-8 (32) + mb-1 (4). */
const HEADER_PX = 42

/**
 * How many event rows fit in a day cell. Every cell in the grid (4–6 rows) is the
 * same size, so one measured cell answers for all of them; it updates when the
 * window (or kiosk screen) changes size or the grid gains/loses a row.
 *
 * Cells are keyed by date, so changing months swaps in a new first cell: the
 * callback ref follows that swap and re-observes the new element. (An observer
 * left on the old, detached cell would read 0 height and pin capacity at 1.)
 */
function usePillCapacity() {
  const [el, setEl] = useState<HTMLSpanElement | null>(null)
  const [capacity, setCapacity] = useState(3)
  useEffect(() => {
    if (!el) return
    const measure = (): void => {
      if (!el.isConnected) return
      setCapacity(Math.max(1, Math.floor((el.clientHeight + GAP_PX) / (PILL_PX + GAP_PX))))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [el])
  return { ref: setEl, capacity }
}

export function MonthView() {
  const range = useViewRange()
  const { occurrences, peopleById, calendarsById } = useCalendarData(range)
  const focusedDate = useUi((s) => s.focusedDate)
  const setFocusedDate = useUi((s) => s.setFocusedDate)
  const setView = useUi((s) => s.setView)
  const openEdit = useUi((s) => s.openEdit)
  const days = eachDay(range, ZONE)
  const weeks = Array.from({ length: Math.ceil(days.length / 7) }, (_, w) => days.slice(w * 7, w * 7 + 7))
  const focusedMonth = DateTime.fromISO(focusedDate, { zone: ZONE }).month
  const { ref: firstCellEvents, capacity } = usePillCapacity()

  const openDay = (key: string): void => {
    setFocusedDate(key)
    setView('day')
  }

  return (
    <div className="flex h-full flex-col px-6 pb-6">
      <div className="grid grid-cols-7 gap-x-2 pb-1">
        {days.slice(0, 7).map((d) => (
          <div key={d.toISODate()} className="px-2 text-sm font-extrabold uppercase text-ink-faint">
            {d.toFormat('ccc')}
          </div>
        ))}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        {weeks.map((week, w) => {
          const keys = week.map((d) => d.toISODate()!)
          // each event is one bar across the days it touches in this week
          const segments = layoutRow(keys, occurrences, ZONE)
          const shown = segments.filter((s) => s.lane < capacity)
          // what doesn't fit is counted as "+N more" beside the date, never clipped silently
          const hiddenOn = keys.map(
            (_, c) => segments.filter((s) => s.lane >= capacity && s.startCol <= c && c <= s.endCol).length
          )
          return (
            <div key={keys[0]} className="relative grid min-h-0 flex-1 grid-cols-7 gap-2">
              {week.map((day, c) => {
                const key = keys[c]
                const i = w * 7 + c
                const today = isToday(key)
                const inMonth = day.month === focusedMonth
                return (
                  // The whole cell opens the day view through a button laid behind
                  // the content (buttons can't nest); event bars sit on top.
                  <div
                    key={key}
                    className={`animate-rise relative flex min-h-0 flex-col overflow-hidden rounded-2xl p-1.5 transition-transform has-[>button:active]:scale-[0.96] ${
                      today ? 'bg-sun-soft ring-2 ring-sun' : inMonth ? 'bg-card/80 shadow-card' : 'bg-paper-deep/30'
                    }`}
                    style={{ animationDelay: `${Math.min(i * 12, 400)}ms` }}
                  >
                    <button
                      type="button"
                      aria-label={`Open ${day.toFormat('cccc, LLLL d')}`}
                      onClick={() => openDay(key)}
                      className="absolute inset-0 rounded-2xl"
                    />
                    <span className="pointer-events-none relative mb-1 flex w-full items-center justify-between gap-1">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-display text-lg ${
                          today ? 'bg-ember text-white' : inMonth ? 'text-ink' : 'text-ink-faint'
                        }`}
                      >
                        {day.day}
                      </span>
                      {hiddenOn[c] > 0 && (
                        <span className="truncate pr-1 text-sm font-extrabold text-ink-faint">+{hiddenOn[c]} more</span>
                      )}
                    </span>
                    {/* the space events may use; measured once to know how many lanes fit */}
                    <span ref={i === 0 ? firstCellEvents : undefined} className="pointer-events-none min-h-0 flex-1" />
                  </div>
                )
              })}
              <div
                className="animate-rise pointer-events-none absolute inset-x-0 bottom-1.5 grid grid-cols-7 content-start gap-x-2 overflow-hidden"
                style={{
                  top: HEADER_PX,
                  gridAutoRows: `${PILL_PX}px`,
                  rowGap: GAP_PX,
                  animationDelay: `${Math.min(w * 84, 400)}ms`
                }}
              >
                {shown.map((segment) => (
                  <EventBar
                    key={segment.item.key}
                    segment={segment}
                    peopleById={peopleById}
                    calendarsById={calendarsById}
                    onTap={openEdit}
                    inset={6}
                    showStartTime
                    className="rounded-md py-0.5 text-sm"
                  />
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
