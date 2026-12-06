// Captures the README screenshots for this fork's changes: the time-grid Day
// and Week views, multi-day bars in Month, the per-person Agenda, and manual
// stars in Settings.
// Seeds a family through the real IPC layer. Output: docs/screenshots/fork-*.png
import { launchApp, newUserData, cleanupUserData } from './e2e-lib.mjs'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const outDir = 'docs/screenshots'
mkdirSync(outDir, { recursive: true })
const userData = newUserData('osl-fork-shots-')
const { app, page } = await launchApp({ userData })

try {
  await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]
    win.setContentSize(1600, 960)
    win.center()
  })

  await page.evaluate(async () => {
    const inv = async (ch, p) => {
      const res = await window.osl.invoke(ch, p)
      if (!res.ok) throw new Error(`${ch}: ${res.error?.message}`)
      return res.data
    }
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    const at = (dayOffset, h, m = 0) => {
      const d = new Date()
      d.setDate(d.getDate() + dayOffset)
      d.setHours(h, m, 0, 0)
      return d.toISOString()
    }

    const emma = await inv('people:create', { name: 'Emma', color: '#46A758', role: 'child' })
    const leo = await inv('people:create', { name: 'Leo', color: '#0091FF', role: 'child' })
    const sam = await inv('people:create', { name: 'Sam', color: '#E5484D', role: 'parent' })
    const alex = await inv('people:create', { name: 'Alex', color: '#8E4EC6', role: 'parent' })
    const all = [emma.id, leo.id, sam.id, alex.id]

    const cal = (await inv('calendars:list', undefined))[0].id
    const timed = (title, day, h, m, endDay, eh, em, people, location = null) =>
      inv('events:create', {
        calendarId: cal, title, start: at(day, h, m), end: at(endDay, eh, em), tz: zone,
        allDay: false, personIds: people, recurrence: null, location
      })
    const ev = (title, day, h, m, durMin, people, location = null) => {
      const end = h * 60 + m + durMin
      return timed(title, day, h, m, day, Math.floor(end / 60), end % 60, people, location)
    }
    const allDay = (title, day, lastDay, people, location = null) =>
      inv('events:create', {
        calendarId: cal, title, start: at(day, 0), end: at(lastDay + 1, 0), tz: zone,
        allDay: true, personIds: people, recurrence: null, location
      })

    // today: overlapping events sit side by side on the time grid
    await ev('Morning run', 0, 6, 30, 45, [alex.id])
    await ev('Dentist — Leo', 0, 9, 0, 60, [leo.id, sam.id], 'Bright Smiles')
    await ev('Team call', 0, 9, 30, 60, [alex.id])
    await ev('Lunch with Grandma', 0, 12, 0, 90, [sam.id, emma.id], 'Corner Café')
    await ev('Soccer practice', 0, 15, 30, 90, [emma.id], 'City Park')
    await ev('Piano lesson', 0, 16, 0, 45, [leo.id])
    await ev('Family movie night', 0, 18, 30, 120, all)
    await allDay('Spirit week', 0, 0, [emma.id, leo.id])

    // the rest of the week
    await ev('Swim class', 1, 16, 0, 60, [leo.id], 'Rec Center')
    await ev('Science fair setup', 1, 14, 0, 120, [emma.id])
    await ev('Book club', 1, 19, 0, 90, [sam.id])
    await ev('Half day — early pickup', 2, 12, 0, 30, [emma.id, leo.id])
    await ev('Date night', 2, 18, 0, 180, [sam.id, alex.id])
    await ev('Orthodontist', 3, 8, 0, 60, [emma.id, sam.id])
    await ev('Soccer game', 3, 10, 0, 90, [emma.id], 'Riverside Fields')
    await ev('Birthday party (Ava)', 4, 13, 0, 150, [emma.id], 'Jump Zone')
    await ev('Piano lesson', 4, 16, 0, 45, [leo.id])
    await ev('Pancake breakfast', 5, 8, 0, 90, all)
    // longer than a day: these span across days in Week and Month
    await timed('Grandparents in town', 1, 15, 0, 3, 11, 0, all)
    await allDay('Camping trip', 4, 6, all, 'Lake Dillon')
    await allDay('Alex — work trip', 9, 11, [alex.id])
    await allDay('Science fair', 12, 12, [emma.id])
    await ev('Parent–teacher conference', 8, 15, 0, 30, [sam.id, alex.id])
    await ev('Swim meet', 10, 9, 0, 180, [leo.id], 'Aquatic Center')
    // nobody assigned: shows in the Agenda's Family column
    await ev('Trash pickup', 1, 7, 0, 30, [])
    await allDay('School holiday', 7, 7, [])

    // stars: some earned, some given by hand
    await inv('stars:adjust', { personId: emma.id, delta: 12 })
    await inv('stars:adjust', { personId: leo.id, delta: 7 })
    await inv('rewards:create', { title: 'Pick the movie', costStars: 10 })
    await inv('rewards:create', { title: 'Ice cream trip', costStars: 15 })
    const chore = (title, p, stars, routine) =>
      inv('chores:create', { title, personId: p, starsValue: stars, recurrence: { freq: 'daily' }, routine })
    await chore('Make bed', emma.id, 1, 'morning')
    await chore('Feed the dog', emma.id, 2, 'evening')
    await chore('Set the table', leo.id, 2, 'evening')
  })

  await page.reload()
  await page.waitForSelector('[data-app-ready="true"]', { timeout: 15000 })
  await page.waitForTimeout(1500)

  const shot = (name) => page.screenshot({ path: join(outDir, name) })
  const go = async (tab) => {
    await page.getByRole('button', { name: tab, exact: true }).click()
    await page.waitForTimeout(1000)
  }

  await go('Day')
  await shot('fork-day.png')
  await go('Week')
  await shot('fork-week.png')
  await go('Month')
  await shot('fork-month.png')
  await go('Agenda')
  await shot('fork-agenda.png')

  await page.getByLabel('Settings').click()
  await page.locator('.animate-sheet-up').getByRole('button', { name: 'Stars', exact: true }).click()
  await page.waitForTimeout(800)
  await shot('fork-stars.png')

  console.log('Fork screenshots written to', outDir)
} finally {
  await app.close()
  cleanupUserData(userData)
}
