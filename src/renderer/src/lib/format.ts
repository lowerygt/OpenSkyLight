import { DateTime } from 'luxon'
import { ZONE } from '../stores/uiStore'

export function local(iso: string): DateTime {
  return DateTime.fromISO(iso, { zone: 'utc' }).setZone(ZONE)
}

export function formatTime(iso: string, timeFormat: '12h' | '24h'): string {
  const d = local(iso)
  if (timeFormat === '24h') return d.toFormat('HH:mm')
  return d.minute === 0 ? d.toFormat('h a').toLowerCase() : d.toFormat('h:mm a').toLowerCase()
}

export function formatTimeRange(startIso: string, endIso: string, timeFormat: '12h' | '24h'): string {
  return `${formatTime(startIso, timeFormat)} – ${formatTime(endIso, timeFormat)}`
}

export function formatDayHeading(dateIso: string): { weekday: string; day: string; month: string } {
  const d = DateTime.fromISO(dateIso, { zone: ZONE })
  return { weekday: d.toFormat('ccc'), day: d.toFormat('d'), month: d.toFormat('LLL') }
}

export function isToday(dateIso: string): boolean {
  return dateIso === DateTime.now().setZone(ZONE).toISODate()
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/)
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')
}

/** Readable text color (white or ink) for a given background hex. */
export { textOn } from './colors'
