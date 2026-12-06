import type { CSSProperties } from 'react'
import type { PersonDto } from '@shared/types'
import { initials, textOn } from '../lib/format'

/**
 * A person's round badge: their picture inside a thin ring of their color, or
 * (with no picture) their initials on their color. `className` sets the size
 * and initials text size; `fill` overrides the initials background (for chips
 * that are already filled with the person's color).
 */
export function PersonAvatar({
  person,
  className = '',
  fill,
  style
}: {
  person: Pick<PersonDto, 'name' | 'color' | 'avatarUrl'>
  className?: string
  fill?: { backgroundColor: string; color: string }
  style?: CSSProperties
}) {
  if (person.avatarUrl) {
    return (
      <span
        className={`block shrink-0 overflow-hidden rounded-full bg-paper-deep ${className}`}
        style={{ border: `2px solid ${person.color}`, ...style }}
      >
        <img src={person.avatarUrl} alt="" draggable={false} className="h-full w-full object-cover" />
      </span>
    )
  }
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full font-extrabold ${className}`}
      style={{ ...(fill ?? { backgroundColor: person.color, color: textOn(person.color) }), ...style }}
    >
      {initials(person.name)}
    </span>
  )
}
