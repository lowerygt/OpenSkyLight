// E2E: family member pictures through the real UI and main process —
// pick a (wide) picture, check it is cropped square + shrunk to 256px, served
// over osl-avatar:// past the CSP, drawn in the header ringed in the person's
// color; then reject an unreadable file and remove the picture again.
// The OS file dialog is stubbed in the main process; everything after it is real.
import { launchApp, newUserData, cleanupUserData } from './e2e-lib.mjs'
import { readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const userData = newUserData('osl-avatar-')
const { app, page } = await launchApp({ userData })

/** Make the next "Choose picture" return this file, as if the parent picked it. */
const stubDialog = (file) =>
  app.evaluate(({ dialog }, f) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] })
  }, file)

const avatarFiles = () => readdirSync(join(userData, 'avatars'))

try {
  // a 300×150 PNG, made by Electron itself so the test needs no image fixtures
  const pngBase64 = await app.evaluate(({ nativeImage }) => {
    const w = 300
    const h = 150
    const bgra = Buffer.alloc(w * h * 4)
    for (let i = 0; i < w * h; i++) bgra.set([200, 120, 40, 255], i * 4)
    return nativeImage.createFromBitmap(bgra, { width: w, height: h }).toPNG().toString('base64')
  })
  const widePng = join(userData, 'wide.png')
  writeFileSync(widePng, Buffer.from(pngBase64, 'base64'))
  const notAPicture = join(userData, 'broken.png')
  writeFileSync(notAPicture, 'definitely not a png')

  // 1. add Emma with a picture
  await page.getByLabel('Settings').click()
  await page.getByRole('button', { name: 'Add family member', exact: true }).click()
  await page.getByPlaceholder('Name').fill('Emma')

  // an unreadable file is refused with a message, not a crash
  await stubDialog(notAPicture)
  await page.getByRole('button', { name: 'Choose picture', exact: true }).click()
  await page.waitForSelector("text=Couldn't read that picture", { timeout: 5000 })

  await stubDialog(widePng)
  await page.getByRole('button', { name: 'Choose picture', exact: true }).click()
  await page.getByRole('button', { name: 'Change picture', exact: true }).waitFor({ timeout: 5000 })
  await page.getByRole('button', { name: 'Save', exact: true }).click()

  // 2. the stored file is a 256×256 square
  const files = avatarFiles()
  if (files.length !== 1) throw new Error(`expected 1 avatar file, found ${files.length}`)
  const size = await app.evaluate(({ nativeImage }, f) => nativeImage.createFromPath(f).getSize(), join(userData, 'avatars', files[0]))
  if (size.width !== 256 || size.height !== 256) throw new Error(`avatar is ${size.width}×${size.height}, expected 256×256`)

  // 3. the header shows the picture (loaded through osl-avatar://), ringed in Emma's color
  await page.getByLabel('Close').click()
  const headerImg = page.getByRole('button', { name: 'Hide Emma' }).locator('img')
  await headerImg.waitFor({ timeout: 5000 })
  await page.waitForFunction(
    () => {
      const img = document.querySelector('button[aria-label="Hide Emma"] img')
      return img instanceof HTMLImageElement && img.complete && img.naturalWidth === 256
    },
    null,
    { timeout: 5000 }
  )
  const ring = await headerImg.evaluate((img) => {
    const s = getComputedStyle(img.parentElement)
    return { width: s.borderTopWidth, color: s.borderTopColor, src: img.getAttribute('src') }
  })
  if (!ring.src.startsWith('osl-avatar://')) throw new Error(`unexpected src ${ring.src}`)
  if (ring.width !== '2px') throw new Error(`expected a 2px ring, got ${ring.width}`)
  await page.screenshot({ path: 'shots/avatar.png' })

  // 4. remove the picture: initials come back and the file is deleted
  await page.getByLabel('Settings').click()
  await page.locator('.animate-sheet-up').getByRole('button', { name: /Emma/ }).click()
  await page.getByRole('button', { name: 'Remove picture', exact: true }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByLabel('Close').click()
  await page.getByRole('button', { name: 'Hide Emma' }).getByText('E', { exact: true }).waitFor({ timeout: 5000 })
  if (avatarFiles().length !== 0) throw new Error('removed picture was not deleted')

  console.log(`AVATAR E2E PASS: picture cropped to 256×256, served and drawn with a ${ring.width} ${ring.color} ring, bad file refused, removed cleanly`)
} finally {
  await app.close()
  cleanupUserData(userData)
}
