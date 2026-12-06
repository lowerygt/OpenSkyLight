import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase, type DbHandle } from '../../src/main/db/client'
import { createAvatarFiles, type AvatarFiles } from '../../src/main/services/avatarFiles'
import { createPeopleService, type PeopleService } from '../../src/main/services/peopleService'
import { AVATAR_FILE_RE } from '../../src/shared/avatar'
import { uuidv7 } from '../../src/shared/uuid'
import { personUpdateSchema } from '../../src/shared/ipc/schemas'

describe('person avatars', () => {
  let dir: string
  let handle: DbHandle
  let avatars: AvatarFiles
  let people: PeopleService

  /** stands in for people:pickAvatar: a processed picture staged in the avatars folder */
  const stage = (): string => {
    const file = `${uuidv7()}.jpg`
    writeFileSync(join(dir, file), 'jpeg bytes')
    return file
  }

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'osl-avatars-'))
    handle = openDatabase(':memory:')
    avatars = createAvatarFiles(dir)
    people = createPeopleService(handle.db, avatars)
  })

  afterEach(() => {
    handle.sqlite.close()
    rmSync(dir, { recursive: true, force: true })
  })

  it('people start without a picture', () => {
    const p = people.create({ name: 'Emma', color: '#46A758', role: 'child' })
    expect(p.avatarUrl).toBeNull()
  })

  it('attaches a staged picture on create and serves it via osl-avatar://', () => {
    const file = stage()
    const p = people.create({ name: 'Emma', color: '#46A758', role: 'child', avatar: file })
    expect(p.avatarUrl).toBe(`osl-avatar://avatars/${file}`)
    expect(people.list()[0].avatarUrl).toBe(p.avatarUrl)
  })

  it('replacing a picture deletes the old file; other edits leave it alone', () => {
    const first = stage()
    const p = people.create({ name: 'Emma', color: '#46A758', role: 'child', avatar: first })
    people.update({ id: p.id, name: 'Emma R' })
    expect(existsSync(join(dir, first))).toBe(true)

    const second = stage()
    const updated = people.update({ id: p.id, avatar: second })
    expect(updated.avatarUrl).toBe(`osl-avatar://avatars/${second}`)
    expect(existsSync(join(dir, first))).toBe(false)
    expect(existsSync(join(dir, second))).toBe(true)
  })

  it('clearing a picture falls back to initials and deletes the file', () => {
    const file = stage()
    const p = people.create({ name: 'Emma', color: '#46A758', role: 'child', avatar: file })
    expect(people.update({ id: p.id, avatar: null }).avatarUrl).toBeNull()
    expect(existsSync(join(dir, file))).toBe(false)
  })

  it('refuses pictures that were never staged', () => {
    expect(() => people.create({ name: 'Emma', color: '#46A758', role: 'child', avatar: `${uuidv7()}.jpg` })).toThrow(
      /no longer available/
    )
    const p = people.create({ name: 'Emma', color: '#46A758', role: 'child' })
    expect(() => people.update({ id: p.id, avatar: `${uuidv7()}.jpg` })).toThrow(/no longer available/)
  })

  it('only bare <uuid>.jpg names pass validation (no path traversal)', () => {
    expect(AVATAR_FILE_RE.test(`${uuidv7()}.jpg`)).toBe(true)
    for (const bad of ['../openskylight.db', '..\\x.jpg', 'a/b.jpg', 'photo.png', '']) {
      expect(personUpdateSchema.safeParse({ id: 'x', avatar: bad }).success).toBe(false)
      expect(avatars.pathOf(bad)).toBeNull()
    }
  })

  it('the launch sweep keeps pictures people use (even removed people) and drops the rest', () => {
    const kept = stage()
    const removedPersons = stage()
    const orphan = stage()
    people.create({ name: 'Emma', color: '#46A758', role: 'child', avatar: kept })
    const gone = people.create({ name: 'Max', color: '#3E63DD', role: 'child', avatar: removedPersons })
    people.remove(gone.id)
    writeFileSync(join(dir, 'notes.txt'), 'not ours')

    people.sweepAvatars()
    expect(readdirSync(dir).sort()).toEqual([kept, removedPersons, 'notes.txt'].sort())
    expect(existsSync(join(dir, orphan))).toBe(false)
  })
})
