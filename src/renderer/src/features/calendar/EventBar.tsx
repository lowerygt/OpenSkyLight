import type { CalendarDto, OccurrenceDto, PersonDto } from '@shared/types'
import type { RowSegment } from '@shared/calendarLayout'
import { occurrenceColors, stripedFill } from '../../lib/colors'
import { formatTime } from '../../lib/format'
import { useSettings } from '../../api/hooks'

/**
 * An event drawn as a bar across a row of day cells (month grid, week band).
 * Placed in a 7-column CSS grid by its segment; an end that carries on into the
 * previous/next row is drawn flat and flush with the cell edge.
 */
export function EventBar({
  segment,
  peopleById,
  calendarsById,
  onTap,
  inset,
  showStartTime = false,
  className = ''
}: {
  segment: RowSegment<OccurrenceDto>
  peopleById: Map<string, PersonDto>
  calendarsById: Map<string, CalendarDto>
  onTap: (occ: OccurrenceDto) => void
  /** px between the bar's own ends and its day cells' edges (the cells' padding) */
  inset: number
  /** lead timed events with their start time, in regular weight (month grid) */
  showStartTime?: boolean
  /** sizing and corner rounding (e.g. rounded-md); ends that carry on are squared off */
  className?: string
}) {
  const { item: occ, startCol, endCol, lane, continuesBefore, continuesAfter } = segment
  const { data: settings } = useSettings()
  // on the piece where a timed event starts
  const startTime = showStartTime && !occ.allDay && !continuesBefore ? formatTime(occ.start, settings?.timeFormat ?? '12h') : null
  return (
    <button
      type="button"
      data-event-bar
      data-span={endCol - startCol + 1}
      title={occ.location ? `${occ.title} — ${occ.location}` : occ.title}
      onClick={() => onTap(occ)}
      className={`pressable pointer-events-auto block min-w-0 truncate px-1.5 text-left ${
        continuesBefore ? 'rounded-l-none' : ''
      } ${continuesAfter ? 'rounded-r-none' : ''} ${className}`}
      style={{
        gridColumn: `${startCol + 1} / ${endCol + 2}`,
        gridRow: lane + 1,
        marginLeft: continuesBefore ? 0 : inset,
        marginRight: continuesAfter ? 0 : inset,
        ...stripedFill(occurrenceColors(occ, peopleById, calendarsById))
      }}
    >
      <span className="font-bold">{occ.title}</span>
      {startTime && (
        <span data-event-time className="ml-1.5 font-normal">
          {startTime}
        </span>
      )}
      {occ.location && (
        <span data-event-location className="ml-1.5 font-normal opacity-90">
          @ {occ.location}
        </span>
      )}
    </button>
  )
}
