import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { DateTime } from 'luxon'
import { inAllDayBand, layoutDayColumns, pressStartMinutes } from '@shared/calendarLayout'
import type { CalendarDto, OccurrenceDto, PersonDto } from '@shared/types'
import { ZONE } from '../../stores/uiStore'
import { occurrenceColors, stripedFill } from '../../lib/colors'
import { formatTime, isToday } from '../../lib/format'
import { RepeatIcon } from '../../components/icons'

/** The hours the grid is sized to show at once; the rest of the day is a scroll away. */
const VIEW_START_HOUR = 6
const VIEW_END_HOUR = 20
/** Hours never get shorter than this, even on a short screen (px). */
const MIN_HOUR_PX = 44
/** Short events still get enough height to read and tap (px). */
const MIN_EVENT_PX = 26
/** Scroll a little above VIEW_START so its hour label (centered on the line) isn't cut in half (px). */
const LABEL_ROOM_PX = 12

/**
 * Width of the hour-label gutter. Views that line things up with the grid's day
 * columns (the week's day headers and all-day band) indent by the same amount.
 */
export const TIME_GUTTER_CLASS = 'pl-16'

/** Fit VIEW_START..VIEW_END to the scroll area's height, re-measured when it resizes. */
function useHourHeight(scroller: React.RefObject<HTMLDivElement | null>): number {
  const [hourPx, setHourPx] = useState(0)
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el) return
    const measure = (): void => setHourPx(Math.max(MIN_HOUR_PX, el.clientHeight / (VIEW_END_HOUR - VIEW_START_HOUR)))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [scroller])
  return hourPx
}

/** Minutes since local midnight, ticking (for the "now" line). */
function useNowMinutes(): number {
  const read = (): number => {
    const now = DateTime.now().setZone(ZONE)
    return now.hour * 60 + now.minute
  }
  const [minutes, setMinutes] = useState(read)
  useEffect(() => {
    const timer = setInterval(() => setMinutes(read()), 30_000)
    return () => clearInterval(timer)
  }, [])
  return minutes
}

/**
 * A scrolling 24-hour grid with an hour axis and one column per day. Each
 * timed event is placed at its start and is as tall as it lasts; events that
 * overlap within a day sit side by side. Events that belong in the all-day band
 * (see inAllDayBand) are left to the view to draw above the grid.
 */
export function TimeGrid({
  days,
  byDay,
  peopleById,
  calendarsById,
  timeFormat,
  onCreate,
  onEdit,
  compact = false
}: {
  /** ISO dates, one column each */
  days: string[]
  byDay: Map<string, OccurrenceDto[]>
  peopleById: Map<string, PersonDto>
  calendarsById: Map<string, CalendarDto>
  timeFormat: '12h' | '24h'
  /** startMin: where on the time scale the press landed (absent when opened from the keyboard) */
  onCreate: (date: string, startMin?: number) => void
  onEdit: (occ: OccurrenceDto) => void
  /** narrow columns (week view): smaller event text */
  compact?: boolean
}) {
  const scroller = useRef<HTMLDivElement>(null)
  const hourPx = useHourHeight(scroller)
  const nowMinutes = useNowMinutes()

  // open each day/week scrolled to the start of the default window (not on every resize)
  const viewKey = `${days[0]}+${days.length}`
  const scrolledFor = useRef<string | null>(null)
  useLayoutEffect(() => {
    if (!hourPx || !scroller.current || scrolledFor.current === viewKey) return
    scroller.current.scrollTop = VIEW_START_HOUR * hourPx - LABEL_ROOM_PX
    scrolledFor.current = viewKey
  }, [hourPx, viewKey])

  const hourLabel = (h: number): string =>
    DateTime.fromObject({ hour: h }).toFormat(timeFormat === '12h' ? 'h a' : 'HH:mm').toLowerCase()
  const roomyAt = compact ? 44 : 52

  return (
    <div
      ref={scroller}
      data-time-grid
      className="animate-rise relative min-h-0 flex-1 overflow-y-auto rounded-card bg-card/70 shadow-card"
    >
      <div className="relative" style={{ height: 24 * hourPx }}>
        {/* hour lines and labels */}
        {Array.from({ length: 24 }, (_, h) => (
          <div key={h} className="pointer-events-none absolute inset-x-0" style={{ top: h * hourPx }}>
            {h > 0 && (
              <span className="absolute left-0 w-14 -translate-y-1/2 text-right text-xs font-extrabold text-ink-faint">
                {hourLabel(h)}
              </span>
            )}
            <div className="absolute right-0 left-16 border-t border-line/70" />
          </div>
        ))}

        <div
          className="absolute inset-y-0 right-0 left-16 grid"
          style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}
        >
          {days.map((date, i) => {
            const today = isToday(date)
            const timed = layoutDayColumns(
              date,
              (byDay.get(date) ?? []).filter((o) => !inAllDayBand(o)),
              ZONE
            )
            return (
              <div
                key={date}
                data-day-column={date}
                className={`relative ${i > 0 ? 'border-l border-line/70' : ''} ${today && days.length > 1 ? 'bg-sun-soft/40' : ''}`}
              >
                {/* empty time: press to add an event on this day, starting where the press landed */}
                <button
                  type="button"
                  aria-label={`Add an event on ${DateTime.fromISO(date, { zone: ZONE }).toFormat('cccc, LLLL d')}`}
                  onClick={(e) => {
                    // a keyboard "click" has no position (detail 0): fall back to the default time
                    if (e.detail === 0) return onCreate(date)
                    const top = e.currentTarget.getBoundingClientRect().top
                    onCreate(date, pressStartMinutes(e.clientY - top, hourPx))
                  }}
                  className="absolute inset-0"
                />

                {/* events: placed by time, overlapping ones side by side */}
                <div className="pointer-events-none absolute inset-y-0 right-1.5 left-0.5">
                  {timed.map(({ item: occ, startMin, endMin, col, cols }) => {
                    const height = Math.max(MIN_EVENT_PX, ((endMin - startMin) / 60) * hourPx - 2)
                    const roomy = height >= roomyAt
                    return (
                      <button
                        key={occ.key}
                        type="button"
                        data-day-event
                        title={occ.title}
                        onClick={() => onEdit(occ)}
                        className={`pressable pointer-events-auto absolute flex overflow-hidden rounded-lg text-left shadow-card ${
                          compact ? 'px-1.5' : 'px-2'
                        } ${roomy ? 'flex-col py-1' : 'items-center gap-2'}`}
                        style={{
                          top: (startMin / 60) * hourPx + 1,
                          height,
                          left: `calc(${(col / cols) * 100}% + 2px)`,
                          width: `calc(${100 / cols}% - 4px)`,
                          ...stripedFill(occurrenceColors(occ, peopleById, calendarsById))
                        }}
                      >
                        {/* the title keeps its room; the time is what gets cut short */}
                        <span className={`max-w-full shrink-0 truncate font-bold ${compact ? 'text-sm' : 'text-base'}`}>
                          {occ.title}
                        </span>
                        <span
                          className={`flex min-w-0 items-center gap-1 overflow-hidden whitespace-nowrap font-semibold opacity-90 ${
                            compact ? 'text-xs' : 'text-sm'
                          }`}
                        >
                          {formatTime(occ.start, timeFormat)} – {formatTime(occ.end, timeFormat)}
                          {occ.isRecurring && <RepeatIcon size={12} className="shrink-0 opacity-80" />}
                        </span>
                        {roomy && occ.location && height >= roomyAt + 24 && (
                          <span className={`min-w-0 truncate font-semibold opacity-90 ${compact ? 'text-xs' : 'text-sm'}`}>
                            {occ.location}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>

                {today && (
                  <div
                    className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-ember"
                    style={{ top: (nowMinutes / 60) * hourPx }}
                  >
                    <span className="absolute -top-[5px] -left-[5px] h-2 w-2 rounded-full bg-ember" />
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
