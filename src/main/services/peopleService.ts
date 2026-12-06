import { and, asc, eq, isNull, max } from 'drizzle-orm'
import { DateTime } from 'luxon'
import type { AppDb } from '../db/client'
import { people } from '../db/schema'
import { uuidv7 } from '@shared/uuid'
import { isoUtc } from '@shared/dates'
import type { PersonCreateInput, PersonDto, PersonUpdateInput } from '@shared/types'
import { avatarUrl } from '@shared/avatar'
import type { AvatarFiles } from './avatarFiles'
import { invalid, notFound } from './errors'

function toDto(row: typeof people.$inferSelect): PersonDto {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    role: row.role,
    sortOrder: row.sortOrder,
    avatarUrl: row.avatarPath ? avatarUrl(row.avatarPath) : null
  }
}

export function createPeopleService(db: AppDb, avatars: AvatarFiles) {
  /** A staged avatar (from people:pickAvatar) must exist before a person can point at it. */
  function checkAvatar(file: string | null | undefined): void {
    if (file && !avatars.exists(file)) throw invalid('That picture is no longer available — choose it again')
  }

  function list(): PersonDto[] {
    return db
      .select()
      .from(people)
      .where(isNull(people.deletedAt))
      .orderBy(asc(people.sortOrder), asc(people.createdAt))
      .all()
      .map(toDto)
  }

  function create(input: PersonCreateInput): PersonDto {
    checkAvatar(input.avatar)
    const [{ value: maxSort }] = db.select({ value: max(people.sortOrder) }).from(people).all()
    const row: typeof people.$inferInsert = {
      id: uuidv7(),
      name: input.name,
      color: input.color,
      role: input.role,
      sortOrder: (maxSort ?? 0) + 1,
      avatarPath: input.avatar ?? null,
      createdAt: isoUtc(DateTime.utc())
    }
    db.insert(people).values(row).run()
    return toDto({ ...row, deletedAt: null, sortOrder: row.sortOrder! } as typeof people.$inferSelect)
  }

  function update(input: PersonUpdateInput): PersonDto {
    checkAvatar(input.avatar)
    const [before] = db
      .select({ avatarPath: people.avatarPath })
      .from(people)
      .where(and(eq(people.id, input.id), isNull(people.deletedAt)))
      .all()
    if (!before) throw notFound('Person')
    const patch: Partial<typeof people.$inferInsert> = {}
    if (input.name !== undefined) patch.name = input.name
    if (input.color !== undefined) patch.color = input.color
    if (input.role !== undefined) patch.role = input.role
    if (input.sortOrder !== undefined) patch.sortOrder = input.sortOrder
    if (input.avatar !== undefined) patch.avatarPath = input.avatar
    const result = db
      .update(people)
      .set(patch)
      .where(and(eq(people.id, input.id), isNull(people.deletedAt)))
      .run()
    if (result.changes === 0) throw notFound('Person')
    // the replaced (or cleared) picture is no longer anyone's
    if (input.avatar !== undefined && before.avatarPath && before.avatarPath !== input.avatar) {
      avatars.remove(before.avatarPath)
    }
    const [row] = db.select().from(people).where(eq(people.id, input.id)).all()
    return toDto(row)
  }

  function remove(id: string): void {
    const result = db
      .update(people)
      .set({ deletedAt: isoUtc(DateTime.utc()) })
      .where(and(eq(people.id, id), isNull(people.deletedAt)))
      .run()
    if (result.changes === 0) throw notFound('Person')
  }

  /** At launch: drop avatar files no person (even a removed one) points at. */
  function sweepAvatars(): void {
    const rows = db.select({ avatarPath: people.avatarPath }).from(people).all()
    avatars.sweep(new Set(rows.flatMap((r) => (r.avatarPath ? [r.avatarPath] : []))))
  }

  return { list, create, update, remove, sweepAvatars }
}

export type PeopleService = ReturnType<typeof createPeopleService>
