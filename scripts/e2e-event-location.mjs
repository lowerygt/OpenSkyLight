// E2E: an edit to an event's location shows up right away — reopening the
// editor straight after saving shows the new location, not a cached old one.
import { launchApp, newUserData, cleanupUserData } from './e2e-lib.mjs'

const userData = newUserData('osl-location-')
const { app, page } = await launchApp({ userData })

try {
  await page.getByRole('button', { name: 'Week', exact: true }).click()
  await page.getByLabel('Add event').click()
  await page.getByPlaceholder("What's happening?").fill('Soccer practice')
  await page.getByPlaceholder('Location (optional)').fill('City Park')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.waitForSelector('text=Soccer practice', { timeout: 5000 })

  const reopen = async () => {
    await page.getByText('Soccer practice').first().click()
    await page.waitForSelector('text=Edit event', { timeout: 5000 })
    const field = page.getByPlaceholder('Location (optional)')
    await page.waitForFunction(
      () => document.querySelector('input[placeholder="Location (optional)"]') !== null,
      null,
      { timeout: 5000 }
    )
    return field
  }
  const expectLocation = async (field, want, step) => {
    // give a refetch a moment to land, then insist on the saved value
    await page.waitForTimeout(500)
    const got = await field.inputValue()
    if (got !== want) throw new Error(`${step}: editor shows location "${got}", expected "${want}"`)
  }

  // 1. open it, change the location, save
  let field = await reopen()
  await expectLocation(field, 'City Park', 'after create')
  await field.fill('Riverside Fields')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.waitForSelector('text=Edit event', { state: 'detached', timeout: 5000 })

  // 2. reopen straight away: the new location must be there
  field = await reopen()
  await expectLocation(field, 'Riverside Fields', 'reopened after edit')

  // 3. clear it, save, reopen: empty
  await field.fill('')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.waitForSelector('text=Edit event', { state: 'detached', timeout: 5000 })
  field = await reopen()
  await expectLocation(field, '', 'reopened after clearing')

  console.log('EVENT LOCATION E2E PASS: location edits show immediately on reopen')
} finally {
  await app.close()
  cleanupUserData(userData)
}
