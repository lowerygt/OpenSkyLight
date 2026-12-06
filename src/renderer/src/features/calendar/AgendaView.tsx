import { useMemo } from 'react'
import { eachDay } from '@shared/dates'
import { splitByPerson, UNASSIGNED_COLUMN } from '@shared/calendarLayout'
import { usePeople, useSettings } from '../../api/hooks'
import { useUi, ZONE } from '../../stores/uiStore'
import { occurrenceColor } from '../../lib/colors'
import { isToday } from '../../lib/format'
import { PersonAvatar } from '../../components/PersonAvatar'
import { EventCard } from './EventCard'
import { useCalendarData, useViewRange } from './useCalendarData'

/** Agenda: one row per day with events, one column per shown family member. */
export function AgendaView() {
  const range = useViewRange()
  const { byDay, peopleById, calendarsById } = useCalendarData(range)
  const { data: people } = usePeople()
  const { data: settings } = useSettings()
  const hiddenPeople = useUi((s) => s.hiddenPeople)
  const openEdit = useUi((s) => s.openEdit)
  const openCreate = useUi((s) => s.openCreate)
  const timeFormat = settings?.timeFormat ?? '12h'
  const days = eachDay(range, ZONE)

  const shown = useMemo(() => (people ?? []).filter((p) => !hiddenPeople.includes(p.id)), [people, hiddenPeople])
  const rows = useMemo(() => {
    const ids = shown.map((p) => p.id)
    // days with nothing on them are skipped, as before
    return days.flatMap((day) => {
      const key = day.toISODate()!
      const occs = byDay.get(key) ?? []
      return occs.length ? [{ day, key, columns: splitByPerson(occs, ids) }] : []
    })
  }, [days, byDay, shown])

  // the extra column only appears when some event in range belongs to no one shown
  const hasUnassigned = rows.some((r) => r.columns.has(UNASSIGNED_COLUMN))
  const columnIds = [...shown.map((p) => p.id), ...(hasUnassigned ? [UNASSIGNED_COLUMN] : [])]
  const gridTemplateColumns = `5rem repeat(${Math.max(columnIds.length, 1)}, minmax(0, 1fr))`
  const maxWidth = `${6 + Math.max(columnIds.length, 1) * 28}rem`

  return (
    <div className="h-full w-full overflow-y-auto px-6 pb-28">
      <div className="mx-auto" style={{ maxWidth }}>
        {rows.length > 0 && columnIds.length > 1 && (
          <div
            className="sticky top-0 z-10 grid gap-4 bg-paper/95 pb-2 backdrop-blur-sm"
            style={{ gridTemplateColumns }}
          >
            <span />
            {columnIds.map((id) => {
              const person = peopleById.get(id)
              return (
                <div key={id || 'unassigned'} className="flex min-w-0 items-center gap-2">
                  {person ? (
                    <PersonAvatar person={person} className="h-9 w-9 shrink-0 text-sm" />
                  ) : (
                    <span className="h-9 w-9 shrink-0 rounded-full bg-paper-deep" />
                  )}
                  <span className="truncate text-lg font-extrabold text-ink">{person ? person.name : 'Family'}</span>
                </div>
              )
            })}
          </div>
        )}

        <div className="flex flex-col gap-2">
          {rows.map(({ day, key, columns }, i) => {
            const today = isToday(key)
            return (
              <div
                key={key}
                className="animate-rise grid gap-4 py-2"
                style={{ gridTemplateColumns, animationDelay: `${i * 30}ms` }}
              >
                <button
                  type="button"
                  onClick={() => openCreate(key)}
                  className={`pressable flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-2xl ${
                    today ? 'bg-ember text-white shadow-card' : 'bg-paper-deep/60 text-ink'
                  }`}
                >
                  <span className={`text-xs font-extrabold uppercase ${today ? 'text-white/80' : 'text-ink-faint'}`}>
                    {day.toFormat('ccc')}
                  </span>
                  <span className="font-display text-3xl leading-none">{day.day}</span>
                  <span className={`text-xs font-bold ${today ? 'text-white/80' : 'text-ink-faint'}`}>
                    {day.toFormat('LLL')}
                  </span>
                </button>
                {columnIds.map((id) => {
                  const person = peopleById.get(id)
                  return (
                    <div key={id || 'unassigned'} className="flex min-w-0 flex-col gap-2">
                      {(columns.get(id) ?? []).map((occ) => (
                        <EventCard
                          key={occ.key}
                          occ={occ}
                          color={person ? person.color : occurrenceColor(occ, peopleById, calendarsById)}
                          timeFormat={timeFormat}
                          peopleById={peopleById}
                          onTap={() => openEdit(occ)}
                          size="lg"
                        />
                      ))}
                    </div>
                  )
                })}
              </div>
            )
          })}
          {rows.length === 0 && (
            <div className="animate-rise mt-20 text-center font-display text-3xl text-ink-faint">
              Nothing coming up — enjoy the quiet
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
