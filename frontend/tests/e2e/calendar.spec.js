import { expect, test } from '@playwright/test'
import { api, goTo, openApp, resetData, setTools, shot } from './helpers'

// "Today" is fixed so the month on the page is always December 2026. The clock is set to noon in
// UTC, which is the evening of the 11th in New York and already the 12th in Auckland: that is what
// the time zone tests below rely on.
const NOW = new Date('2026-12-11T12:00:00Z')

test.use({ timezoneId: 'Europe/Vienna', locale: 'en-US' })

const WITH_CALENDAR = ['notebook', 'drawing', 'todo', 'code', 'calendar']

test.beforeEach(async ({ page }) => {
  await resetData()
  await setTools(WITH_CALENDAR)
  await page.clock.setFixedTime(NOW)
})

async function openCalendar(page) {
  await openApp(page)
  await goTo(page, 'Calendar')
  await expect(page.locator('.cal-title')).toBeVisible()
}

const day = (page, iso) => page.locator(`[data-day="${iso}"]`)
const eventTitles = (page) => page.locator('.event-title')

async function addEvent(page, { title, time, end, note }) {
  await page.locator('.cal-title').fill(title)
  if (time) await page.locator('.cal-time:not(.cal-end)').fill(time)
  if (end) await page.locator('.cal-end').fill(end)
  if (note) await page.locator('.cal-note').fill(note)
  await page.locator('.add-btn').click()
}

test.describe('the calendar is a tool like the others', () => {
  test('stays hidden in a diary that never chose it, and is found in the tools dialog', async ({ page }) => {
    await setTools(['notebook', 'drawing', 'todo', 'code'], { seen: ['notebook', 'drawing', 'todo', 'code'] })
    await openApp(page)
    await expect(page.locator('.tab[aria-label="Calendar"]')).toHaveCount(0)
    // A tool the diary has not seen yet is announced with a dot on the Tools tab
    await expect(page.locator('.tab-dot')).toBeVisible()

    await page.getByRole('button', { name: 'Choose tools' }).click()
    const dialog = page.getByRole('dialog', { name: 'Your tools' })
    await expect(dialog.locator('[data-tool="calendar"]')).toContainText('New')
    await dialog.getByRole('switch', { name: 'Show Calendar' }).click()
    await expect(page.locator('.tab[aria-label="Calendar"]')).toBeVisible()
  })

  test('opens with Alt+5 and shows its colour', async ({ page }) => {
    await openApp(page)
    await page.keyboard.press('Alt+5')
    await expect(page.locator('.book')).toHaveAttribute('data-tool', 'calendar')
    await expect(page.locator('.tab[aria-label="Calendar"]')).toHaveAttribute('aria-keyshortcuts', 'Alt+5')
  })

  test('loads its events only when it is shown', async ({ page }) => {
    await setTools(['notebook', 'drawing', 'todo', 'code'])
    const asked = []
    page.on('request', r => { if (new URL(r.url()).pathname === '/events') asked.push(r.url()) })
    await openApp(page)
    await page.waitForLoadState('networkidle')
    expect(asked).toEqual([])
  })

  test('hiding the calendar keeps its events', async ({ page }) => {
    await api.create('events', { title: 'Dentist', date: '2026-12-11', time: '09:00', note: '' })
    await setTools(['notebook'])
    await openApp(page)
    expect(await api.list('events')).toHaveLength(1)

    await setTools(WITH_CALENDAR)
    await page.reload()
    await goTo(page, 'Calendar')
    await expect(eventTitles(page)).toHaveValue('Dentist')
  })
})

test.describe('the month', () => {
  test('shows December 2026 with Monday first, today marked and selected', async ({ page }) => {
    await openCalendar(page)
    await expect(page.locator('.pg-head h2').first()).toHaveText('December 2026')
    await expect(page.locator('[role="columnheader"]').first()).toHaveText('Mo')
    await expect(day(page, '2026-12-11')).toHaveAttribute('aria-current', 'date')
    await expect(day(page, '2026-12-11')).toHaveClass(/selected/)
    // 1 December 2026 is a Tuesday: the grid starts on Monday, 30 November
    await expect(page.locator('[data-day]').first()).toHaveAttribute('data-day', '2026-11-30')
    await shot(page, 'calendar-empty')
  })

  test('pages through the months, over the year end, and back to today', async ({ page }) => {
    await openCalendar(page)
    await page.getByRole('button', { name: 'Next month' }).click()
    await expect(page.locator('.pg-head h2').first()).toHaveText('January 2027')
    // The selected day follows into the new month
    await expect(day(page, '2027-01-11')).toHaveClass(/selected/)

    await page.getByRole('button', { name: 'Previous month' }).click()
    await page.getByRole('button', { name: 'Previous month' }).click()
    await expect(page.locator('.pg-head h2').first()).toHaveText('November 2026')

    await page.getByRole('button', { name: 'Today' }).click()
    await expect(page.locator('.pg-head h2').first()).toHaveText('December 2026')
    await expect(day(page, '2026-12-11')).toHaveClass(/selected/)
  })

  test('keeps 31 January from overflowing into March', async ({ page }) => {
    await openCalendar(page)
    await day(page, '2026-12-31').click()
    for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Next month' }).click()
    await expect(page.locator('.pg-head h2').first()).toHaveText('February 2027')
    await expect(day(page, '2027-02-28')).toHaveClass(/selected/)
  })

  test('has 29 days in February of a leap year and 28 otherwise', async ({ page }) => {
    await openCalendar(page)
    const count = async () => page.locator('[data-day]:not(.outside)').count()

    // Go to February 2027 (28 days), then February 2028 (29 days)
    for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Next month' }).click()
    expect(await count()).toBe(28)
    for (let i = 0; i < 12; i++) await page.getByRole('button', { name: 'Next month' }).click()
    await expect(page.locator('.pg-head h2').first()).toHaveText('February 2028')
    expect(await count()).toBe(29)
  })
})

test.describe('events', () => {
  test('adds an event to the selected day, with a time and a note', async ({ page }) => {
    await openCalendar(page)
    await day(page, '2026-12-15').click()
    await expect(page.locator('.add .section-label')).toContainText('Tuesday, December 15')

    await addEvent(page, { title: 'Dentist', time: '09:30', note: 'Bring the card' })

    await expect(day(page, '2026-12-15').locator('.dot')).toBeVisible()
    await expect(day(page, '2026-12-15')).toHaveAttribute('aria-label', 'Tuesday, December 15, 1 event')
    await expect(page.locator('.cal-title')).toHaveValue('')
    await expect(page.locator('.cal-title')).toBeFocused()
    await expect(eventTitles(page)).toHaveValue('Dentist')
    await expect(page.locator('.event-time')).toHaveValue('09:30')
    await expect(page.locator('.event-note')).toHaveValue('Bring the card')

    await expect.poll(async () => (await api.list('events'))[0]).toMatchObject({
      title: 'Dentist', date: '2026-12-15', time: '09:30', note: 'Bring the card'
    })
    await shot(page, 'calendar')
  })

  test('adds an event with the Enter key, as an all-day event', async ({ page }) => {
    await openCalendar(page)
    await page.locator('.cal-title').fill('Holiday')
    await page.keyboard.press('Enter')
    await expect(eventTitles(page)).toHaveValue('Holiday')
    await expect.poll(async () => (await api.list('events'))[0]).toMatchObject({ date: '2026-12-11', time: null })
  })

  test('does not add an event without a title', async ({ page }) => {
    await openCalendar(page)
    await page.locator('.add-btn').click()
    await expect(page.locator('.cal-title')).toBeFocused()
    expect(await api.list('events')).toHaveLength(0)
  })

  test('survives a reload', async ({ page }) => {
    await openCalendar(page)
    await addEvent(page, { title: 'Dentist', time: '09:30' })
    await expect.poll(async () => (await api.list('events')).length).toBe(1)

    await page.reload()
    await expect(page.locator('.tab[aria-label="Calendar"]')).toBeVisible()
    await goTo(page, 'Calendar')
    await expect(eventTitles(page)).toHaveValue('Dentist')
  })

  test('lists the events of the day by time, all-day first, and the later ones below', async ({ page }) => {
    await api.create('events', { title: 'Evening', date: '2026-12-11', time: '19:00', note: '' })
    await api.create('events', { title: 'Morning', date: '2026-12-11', time: '07:30', note: '' })
    await api.create('events', { title: 'Birthday', date: '2026-12-11', note: '' })
    await api.create('events', { title: 'Choir', date: '2026-12-14', time: '18:00', note: '' })
    await openCalendar(page)

    await expect(eventTitles(page)).toHaveCount(3)
    expect(await eventTitles(page).evaluateAll(list => list.map(i => i.value))).toEqual(['Birthday', 'Morning', 'Evening'])
    await expect(page.locator('.upcoming')).toHaveCount(1)
    await expect(page.locator('.pg-sub').nth(1)).toHaveText('4 upcoming events')
  })

  test('opens the day of an upcoming event when it is clicked', async ({ page }) => {
    await api.create('events', { title: 'Choir', date: '2026-12-14', time: '18:00', note: '' })
    await openCalendar(page)
    await page.locator('.upcoming').click()
    await expect(day(page, '2026-12-14')).toHaveClass(/selected/)
    await expect(eventTitles(page)).toHaveValue('Choir')
  })

  test('edits a title, a time and a note in place and keeps the order', async ({ page }) => {
    await api.create('events', { title: 'First', date: '2026-12-11', time: '08:00', note: '' })
    await api.create('events', { title: 'Second', date: '2026-12-11', time: '09:00', note: '' })
    await openCalendar(page)

    await eventTitles(page).first().fill('Renamed')
    await eventTitles(page).first().press('Tab')
    await page.locator('.event-time').first().fill('10:00')
    await page.locator('.event-time').first().press('Tab')

    // The event moved behind the other one because of its new time
    await expect.poll(async () => eventTitles(page).evaluateAll(list => list.map(i => i.value))).toEqual(['Second', 'Renamed'])
    await expect.poll(async () => (await api.list('events')).map(e => `${e.title} ${e.time}`)).toEqual(['Second 09:00', 'Renamed 10:00'])

    await page.locator('.event-note').last().fill('Remember this')
    await page.locator('.event-note').last().press('Tab')
    await expect.poll(async () => (await api.list('events')).find(e => e.title === 'Renamed').note).toBe('Remember this')
  })

  test('puts the old title back when a title is emptied', async ({ page }) => {
    await api.create('events', { title: 'Keep me', date: '2026-12-11', note: '' })
    await openCalendar(page)
    await eventTitles(page).first().fill('')
    await eventTitles(page).first().press('Tab')
    await expect(eventTitles(page).first()).toHaveValue('Keep me')
    expect((await api.list('events'))[0].title).toBe('Keep me')
  })

  test('deletes an event after confirmation, and keeps it after Cancel', async ({ page }) => {
    await api.create('events', { title: 'Dentist', date: '2026-12-11', note: '' })
    await openCalendar(page)
    await page.locator('.event').hover()
    await page.getByRole('button', { name: 'Delete Dentist' }).click()
    await expect(page.locator('.modal-title')).toHaveText('Delete event?')
    await expect(page.locator('.modal-message')).toContainText('Dentist')
    await page.getByRole('button', { name: 'Cancel' }).click()
    await expect(eventTitles(page)).toHaveCount(1)

    await page.locator('.event').hover()
    await page.getByRole('button', { name: 'Delete Dentist' }).click()
    await page.locator('.btn-confirm').click()
    await expect(eventTitles(page)).toHaveCount(0)
    await expect(day(page, '2026-12-11').locator('.dot')).toHaveCount(0)
    await expect.poll(async () => (await api.list('events')).length).toBe(0)
  })

  test('shows a friendly line for a day without events', async ({ page }) => {
    await openCalendar(page)
    await expect(page.getByText('Nothing planned for this day.')).toBeVisible()
  })
})

test.describe('end times', () => {
  test('adds an event with a start and an end, and shows how long it lasts', async ({ page }) => {
    await openCalendar(page)
    await addEvent(page, { title: 'Workshop', time: '09:00', end: '10:30' })

    await expect(page.locator('.event-end')).toHaveValue('10:30')
    await expect(page.locator('.event-dur')).toHaveText('1 h 30 min')
    await expect.poll(async () => (await api.list('events'))[0]).toMatchObject({ time: '09:00', end_time: '10:30' })
    await shot(page, 'calendar-duration')
  })

  test('does not save an end before the start, and says why', async ({ page }) => {
    await openCalendar(page)
    await page.locator('.cal-title').fill('Wrong')
    await page.locator('.cal-time:not(.cal-end)').fill('10:00')
    await page.locator('.cal-end').fill('09:00')
    await expect(page.locator('.problem')).toHaveText('The end must be after the start')
    await page.locator('.add-btn').click()
    expect(await api.list('events')).toHaveLength(0)

    await page.locator('.cal-end').fill('11:00')
    await expect(page.locator('.problem')).toBeHidden()
    await page.locator('.add-btn').click()
    await expect.poll(async () => (await api.list('events')).length).toBe(1)
  })

  test('changes the end time of an event and puts the old one back when it is not after the start', async ({ page }) => {
    await api.create('events', { title: 'Workshop', date: '2026-12-11', time: '09:00', end_time: '10:00', note: '' })
    await openCalendar(page)

    await page.locator('.event-end').fill('08:00')
    await page.locator('.event-end').press('Tab')
    await expect(page.locator('.event-end')).toHaveValue('10:00')

    await page.locator('.event-end').fill('12:00')
    await page.locator('.event-end').press('Tab')
    await expect.poll(async () => (await api.list('events'))[0].end_time).toBe('12:00')
  })

  test('an all-day event cannot have an end time', async ({ page }) => {
    await api.create('events', { title: 'Holiday', date: '2026-12-11', note: '' })
    await openCalendar(page)
    await expect(page.locator('.event-end')).toBeDisabled()
  })
})

test.describe('views', () => {
  test.beforeEach(async () => {
    await api.create('events', { title: 'Dentist', date: '2026-12-11', time: '09:00', end_time: '10:00', note: '' })
    await api.create('events', { title: 'Choir', date: '2026-12-14', time: '18:00', note: '' })
    await api.create('events', { title: 'Party', date: '2026-12-30', note: '' })
  })

  const view = (page, name) => page.getByRole('group', { name: 'View' }).getByRole('button', { name })

  test('shows the week of the selected day with the times of its events', async ({ page }) => {
    await openCalendar(page)
    await view(page, 'Week').click()
    await expect(view(page, 'Week')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.day-block')).toHaveCount(7)
    await expect(page.locator('.day-block').nth(4).locator('.when')).toHaveText('09:00 to 10:00, 1 h')
    await expect(page.locator('.day-block').nth(4).locator('.day-head')).toHaveAttribute('aria-current', 'date')
    await shot(page, 'calendar-week')

    await page.getByRole('button', { name: 'Next week' }).click()
    await expect(page.locator('.day-block').nth(0).locator('.day-head')).toContainText('Monday 14')
    await expect(page.locator('.day-block').nth(0).locator('.when')).toHaveText('18:00')
    await page.getByRole('button', { name: 'Previous week' }).click()
    await page.getByRole('button', { name: 'Previous week' }).click()
    await expect(page.locator('.day-block').nth(0).locator('.day-head')).toContainText('Monday 30')
  })

  test('selects a day from the week and shows its events on the right page', async ({ page }) => {
    await openCalendar(page)
    await view(page, 'Week').click()
    await page.locator('.day-block').nth(5).locator('.day-head').click()
    await expect(page.locator('#agenda-day')).toHaveText('Saturday, December 12')
  })

  test('calls today and tomorrow by name in the agenda and in the list of upcoming events', async ({ page }) => {
    await api.create('events', { title: 'Tomorrow thing', date: '2026-12-12', note: '' })
    await openCalendar(page)
    await view(page, 'Agenda').click()
    await expect(page.locator('.group-head')).toHaveText(['Today, Friday, December 11', 'Tomorrow, Saturday, December 12', 'Monday, December 14', 'Wednesday, December 30'])

    await view(page, 'Month').click()
    await expect(page.locator('.up-date').first()).toHaveText('Tomorrow, Dec 12')
  })

  test('lists the agenda from the selected day on, grouped by day', async ({ page }) => {
    await openCalendar(page)
    await view(page, 'Agenda').click()
    await expect(page.locator('.group')).toHaveCount(3)
    await expect(page.locator('.group-head').first()).toHaveText('Today, Friday, December 11')
    await expect(page.getByRole('button', { name: /Next (month|week)/ })).toHaveCount(0)
    await shot(page, 'calendar-agenda')

    await page.locator('.group-head', { hasText: 'December 14' }).click()
    await expect(page.locator('.group')).toHaveCount(2)
  })

  test('remembers the view after a reload', async ({ page }) => {
    await openCalendar(page)
    await view(page, 'Week').click()
    await page.reload()
    await goTo(page, 'Calendar')
    await expect(page.locator('.week')).toBeVisible()
    await expect(view(page, 'Week')).toHaveAttribute('aria-pressed', 'true')
  })

  test('adds an event in the week view to the selected day', async ({ page }) => {
    await openCalendar(page)
    await view(page, 'Week').click()
    await page.locator('.day-block').nth(2).locator('.day-head').click()
    await addEvent(page, { title: 'Lunch', time: '12:00', end: '13:00' })
    await expect(page.locator('.day-block').nth(2).locator('.when')).toHaveText('12:00 to 13:00, 1 h')
  })

  test('the week fits a narrow screen without sideways scrolling', async ({ page }) => {
    await page.setViewportSize({ width: 420, height: 820 })
    await openCalendar(page)
    await view(page, 'Week').click()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await shot(page, 'calendar-week-narrow')
  })
})

test.describe('keyboard', () => {
  test('moves through the grid with the arrow keys and selects with Enter', async ({ page }) => {
    await openCalendar(page)
    await day(page, '2026-12-11').focus()

    await page.keyboard.press('ArrowRight')
    await expect(day(page, '2026-12-12')).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(day(page, '2026-12-19')).toBeFocused()
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('ArrowUp')
    await expect(day(page, '2026-12-11')).toBeFocused()
    // Moving the focus does not change the selected day yet
    await page.keyboard.press('ArrowRight')
    await expect(day(page, '2026-12-11')).toHaveClass(/selected/)

    await page.keyboard.press('Enter')
    await expect(day(page, '2026-12-12')).toHaveClass(/selected/)
    await expect(page.locator('.add .section-label')).toContainText('Saturday, December 12')
  })

  test('goes on into the next month and with Page Down, and has one tab stop', async ({ page }) => {
    await openCalendar(page)
    await day(page, '2026-12-11').focus()
    await page.keyboard.press('PageDown')
    await expect(page.locator('.pg-head h2').first()).not.toHaveText('December 2026')
    await expect(day(page, '2027-01-11')).toBeFocused()

    await day(page, '2027-01-31').click()
    await page.keyboard.press('ArrowRight')
    await expect(page.locator('.pg-head h2').first()).toHaveText('February 2027')
    expect(await page.locator('[data-day][tabindex="0"]').count()).toBe(1)
  })

  test('Alt+N puts the cursor into the title field', async ({ page }) => {
    await openCalendar(page)
    await day(page, '2026-12-11').focus()
    await page.keyboard.press('Alt+n')
    await expect(page.locator('.cal-title')).toBeFocused()
  })

  test('gives every day a spoken label with the number of events', async ({ page }) => {
    await api.create('events', { title: 'A', date: '2026-12-11', note: '' })
    await api.create('events', { title: 'B', date: '2026-12-11', note: '' })
    await openCalendar(page)
    await expect(day(page, '2026-12-11')).toHaveAttribute('aria-label', 'Friday, December 11, 2 events')
    await expect(day(page, '2026-12-12')).toHaveAttribute('aria-label', 'Saturday, December 12')
  })
})

test.describe('dates do not move with the time zone', () => {
  // The clock is 12:00 UTC on 11 December. Where it is already the 12th, that day is "today".
  for (const [zone, today] of [['Pacific/Auckland', '2026-12-12'], ['America/Los_Angeles', '2026-12-11'], ['Pacific/Kiritimati', '2026-12-12'], ['Pacific/Pago_Pago', '2026-12-11']]) {
    test.describe(zone, () => {
      test.use({ timezoneId: zone })

      test(`takes ${today} as today and stores the day that was picked`, async ({ page }) => {
        await openCalendar(page)
        await expect(day(page, today)).toHaveAttribute('aria-current', 'date')
        await expect(day(page, today)).toHaveClass(/selected/)

        await day(page, '2026-12-24').click()
        await addEvent(page, { title: 'Christmas Eve', time: '23:30' })
        await expect.poll(async () => (await api.list('events'))[0]).toMatchObject({ date: '2026-12-24', time: '23:30' })

        await page.reload()
        await goTo(page, 'Calendar')
        await expect(day(page, '2026-12-24')).toHaveAttribute('aria-label', 'Thursday, December 24, 1 event')
      })
    })
  }
})

test.describe('layout', () => {
  test('works on a narrow screen with a page switch', async ({ page }) => {
    await page.setViewportSize({ width: 420, height: 820 })
    await api.create('events', { title: 'Dentist', date: '2026-12-11', time: '09:00', note: '' })
    await openCalendar(page)
    await expect(page.locator('[role="grid"]')).toBeVisible()
    // All seven columns fit without a sideways scroll
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await shot(page, 'calendar-narrow')

    await page.locator('.page-switch').getByRole('button', { name: 'Agenda' }).click()
    await expect(eventTitles(page)).toHaveValue('Dentist')
  })

  test('looks right in night mode', async ({ page }) => {
    await api.create('events', { title: 'Dentist', date: '2026-12-11', time: '09:00', note: '' })
    await api.create('events', { title: 'Choir', date: '2026-12-14', time: '18:00', note: '' })
    await openCalendar(page)
    await page.getByLabel('Night mode').check()
    await shot(page, 'calendar-night')
  })
})
