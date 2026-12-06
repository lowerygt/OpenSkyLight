import { dialog, nativeImage, net, protocol } from 'electron'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { uuidv7 } from '@shared/uuid'
import { avatarUrl } from '@shared/avatar'
import type { AvatarFiles } from './services/avatarFiles'
import { invalid } from './services/errors'

const AVATAR_SIZE = 256

/** Avatars are served through osl-avatar:// so the sandboxed renderer never touches the filesystem. */
export function registerAvatarProtocol(files: AvatarFiles): void {
  protocol.handle('osl-avatar', (request) => {
    const name = decodeURIComponent(new URL(request.url).pathname.replace(/^\//, ''))
    const full = files.pathOf(name)
    if (!full) return new Response('not found', { status: 404 })
    return net.fetch(pathToFileURL(full).toString())
  })
}

/**
 * Let a parent choose a picture, then center-crop it square and shrink it to
 * 256px so a 12 MP phone photo isn't decoded for every little avatar circle.
 * The file is staged (not yet attached to anyone): people:create/update attach
 * it, and anything never attached is swept at the next launch.
 */
export async function pickAvatar(files: AvatarFiles): Promise<{ avatar: string | null; url: string | null }> {
  const result = await dialog.showOpenDialog({
    title: 'Choose a picture',
    properties: ['openFile'],
    filters: [{ name: 'Pictures', extensions: ['jpg', 'jpeg', 'png'] }]
  })
  if (result.canceled || result.filePaths.length === 0) return { avatar: null, url: null }

  const image = nativeImage.createFromPath(result.filePaths[0])
  if (image.isEmpty()) throw invalid("Couldn't read that picture — try a JPG or PNG")
  const { width, height } = image.getSize()
  const side = Math.min(width, height)
  const square = image
    .crop({ x: Math.floor((width - side) / 2), y: Math.floor((height - side) / 2), width: side, height: side })
    .resize({ width: AVATAR_SIZE, height: AVATAR_SIZE, quality: 'best' })

  const file = `${uuidv7()}.jpg`
  writeFileSync(join(files.dir, file), square.toJPEG(88))
  return { avatar: file, url: avatarUrl(file) }
}
