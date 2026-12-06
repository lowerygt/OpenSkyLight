import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { AVATAR_FILE_RE } from '@shared/avatar'

/** Plain filesystem side of avatar storage (no Electron APIs, so it is unit-testable). */
export function createAvatarFiles(dir: string) {
  mkdirSync(dir, { recursive: true })

  function pathOf(file: string): string | null {
    return AVATAR_FILE_RE.test(file) ? join(dir, file) : null
  }

  function exists(file: string): boolean {
    const p = pathOf(file)
    return p !== null && existsSync(p)
  }

  function remove(file: string): void {
    const p = pathOf(file)
    if (p) rmSync(p, { force: true })
  }

  /** Delete avatar files no person row points at (pictures picked but never saved, replaced ones). */
  function sweep(referenced: Set<string>): void {
    for (const f of readdirSync(dir)) {
      if (AVATAR_FILE_RE.test(f) && !referenced.has(f)) remove(f)
    }
  }

  return { dir, pathOf, exists, remove, sweep }
}

export type AvatarFiles = ReturnType<typeof createAvatarFiles>
