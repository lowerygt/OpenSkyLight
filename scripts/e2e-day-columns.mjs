// E2E: the Day view has a time-grid column per family member. A shared event
// shows in each of its people's columns, an event for no one gets a Family
// column, hiding a person drops their column, and pressing empty time in a
// person's column starts an event already assigned to them.
import { launchApp, newUserData, cleanupUserData } from './e2e-lib.mjs'

const userData = newUserData('osl-daycols-')
const { app, page } = await launchApp({ userData })

try {
  const ids = await page.evaluate(async () => {
    const inv = async (ch, p) => {
      const res = await window.osl.invoke(ch, p)
      if (!res.ok) throw new Error(`${ch}: ${res.error?.message}`)
      return res.data
    }
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    const at = (h) => {
      const d = new Date()
      d.setHours(h, 0, 0, 0)
      return d.toISOString()
    }
    const emma = await inv('people:create', { name: 'Emma', color: '#46A758', role: 'child' })
    const leo = await inv('people:create', { name: 'Leo', color: '#0091FF', role: 'child' })
    const cal = (await inv('calendars:list', undefined))[0].id
    const ev = (title, h, personIds) =>
      inv('events:create', { calendarId: cal, title, start: at(h), end: at(h + 1), tz: zone, allDay: false, personIds, recurrence: null })
    await ev('Soccer practice', 10, [emma.id])
    await ev('Family lunch', 12, [emma.id, leo.id])
    await ev('Trash pickup', 8, [])
    return { emma: emma.id, leo: leo.id }
  })
  await page.reload()
  await page.waitForSelector('[data-app-ready="true"]', { timeout: 15000 })
  await page.getByRole('button', { name: 'Day', exact: true }).click()

  // columns: Emma, Leo, and Family (for the unassigned event)
  const headers = async () => page.locator('[data-day-person]').evaluateAll((els) => els.map((e) => e.getAttribute('data-day-person')))
  await page.waitForSelector('[data-day-person="Family"]', { timeout: 5000 })
  let got = await headers()
  if (got.join(',') !== 'Emma,Leo,Family') throw new Error(`columns are ${got.join(',')}`)

  // each column holds only its own events; the shared one is in both
  const titlesIn = (i) =>
    page.locator('[data-time-grid] [data-day-column]').nth(i).locator('[data-day-event]').evaluateAll((els) => els.map((e) => e.getAttribute('title')).sort())
  const want = [['Family lunch', 'Soccer practice'], ['Family lunch'], ['Trash pickup']]
  for (let i = 0; i < 3; i++) {
    const t = await titlesIn(i)
    if (t.join('|') !== want[i].join('|')) throw new Error(`column ${got[i]} shows ${t.join(', ')}`)
  }

  // hiding Leo drops his column
  await page.getByRole('button', { name: 'Hide Leo' }).click()
  await page.waitForFunction(() => !document.querySelector('[data-day-person="Leo"]'), null, { timeout: 5000 })
  got = await headers()
  if (got.join(',') !== 'Emma,Family') throw new Error(`with Leo hidden, columns are ${got.join(',')}`)
  await page.getByRole('button', { name: 'Show Leo' }).click()
  await page.waitForSelector('[data-day-person="Leo"]', { timeout: 5000 })

  // pressing empty time in Leo's column starts an event for Leo
  await page.getByRole('button', { name: /^Add an event for Leo/ }).click({ position: { x: 40, y: 15 * 60 } })
  await page.waitForSelector('text=New event', { timeout: 5000 })
  await page.getByPlaceholder("What's happening?").fill('Piano lesson')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.waitForSelector('text=New event', { state: 'detached', timeout: 5000 })
  const piano = await page.evaluate(async () => {
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    const end = new Date(start.getTime() + 864e5)
    const res = await window.osl.invoke('events:getOccurrences', { start: start.toISOString(), end: end.toISOString() })
    return res.data.find((o) => o.title === 'Piano lesson')
  })
  if (!piano) throw new Error('new event was not saved')
  if (piano.personIds.join(',') !== ids.leo) throw new Error(`new event is for ${piano.personIds.join(',')}, expected Leo`)
  const leoTitles = await titlesIn(1)
  if (!leoTitles.includes('Piano lesson')) throw new Error(`Leo's column shows ${leoTitles.join(', ')}`)
  await page.screenshot({ path: 'shots/day-columns.png' })

  console.log('DAY COLUMNS E2E PASS: a column per person, shared events in each, Family column, hide works, new event pre-assigned')
} finally {
  await app.close()
  cleanupUserData(userData)
}
