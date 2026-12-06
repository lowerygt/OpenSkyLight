/**
 * Avatars are stored as <uuidv7>.jpg in the userData avatars folder. Only the
 * bare file name ever crosses IPC, so this pattern is also the path-traversal
 * guard for both the osl-avatar:// protocol and person create/update.
 */
export const AVATAR_FILE_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/

export function avatarUrl(file: string): string {
  return `osl-avatar://avatars/${file}`
}
