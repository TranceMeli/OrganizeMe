import { expect, test } from '@playwright/test'
import { api, goTo, openApp, resetData, setDate, setTools } from './helpers'

// What the tools that came with the tool selection do when the server does not answer. The requests
// are blocked in the page, so this works the same in every browser. The server itself keeps running.
test.use({ timezoneId: 'Europe/Vienna', locale: 'en-US' })

const ALL = ['notebook', 'drawing', 'todo', 'code', 'calendar', 'links']

test.beforeEach(async ({ page }) => {
  await resetData()
  await setTools(ALL)
  await page.clock.setFixedTime(new Date('2026-12-11T12:00:00Z'))
})

/** Blocks the requests of the given methods to a collection, until the returned function is called. */
async function block(page, collection, methods = ['POST', 'PUT', 'DELETE']) {
  const handler = (route) => (methods.includes(route.request().method()) ? route.abort() : route.continue())
  await page.route(new RegExp(`/${collection}(/[^/]+)?$`), handler)
  return () => page.unroute(new RegExp(`/${collection}(/[^/]+)?$`), handler)
}

const failed = (page) => expect(page.locator('.save')).toContainText("Couldn't save")
const saved = (page) => expect(page.locator('.save')).toContainText('Saved')

test.describe('calendar', () => {
  async function openCalendar(page) {
    await openApp(page)
    await goTo(page, 'Calendar')
    await expect(page.locator('.cal-title')).toBeVisible()
  }

  test('keeps what was typed when an event cannot be saved, and saves it when the server is back', async ({ page }) => {
    await openCalendar(page)
    const unblock = await block(page, 'events')

    await page.locator('.cal-title').fill('Dentist')
    await page.locator('.cal-time:not(.cal-end)').fill('09:30')
    await page.locator('.add-btn').click()
    await failed(page)
    await expect(page.locator('.cal-title')).toHaveValue('Dentist')
    await expect(page.locator('.event-title')).toHaveCount(0)
    expect(await api.list('events')).toHaveLength(0)

    await unblock()
    await page.locator('.add-btn').click()
    await saved(page)
    await expect(page.locator('.event-title')).toHaveValue('Dentist')
    await expect.poll(async () => (await api.list('events')).map(e => e.title)).toEqual(['Dentist'])
    await expect(page.locator('.cal-title')).toHaveValue('')
  })

  test('offers Retry when a change to an event cannot be saved', async ({ page }) => {
    await api.create('events', { title: 'Meeting', date: '2026-12-11', note: '' })
    await openCalendar(page)
    const unblock = await block(page, 'events')

    await page.locator('.event-title').fill('Meeting moved')
    await page.locator('.event-title').blur()
    await failed(page)
    await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible()
    expect((await api.list('events'))[0].title).toBe('Meeting')

    await unblock()
    await page.getByRole('button', { name: 'Retry' }).click()
    await saved(page)
    await expect.poll(async () => (await api.list('events'))[0].title).toBe('Meeting moved')
  })

  test('keeps an event that could not be deleted', async ({ page }) => {
    await api.create('events', { title: 'Keep me', date: '2026-12-11', note: '' })
    await openCalendar(page)
    await block(page, 'events')

    await page.getByRole('button', { name: 'Delete Keep me' }).click()
    await page.locator('.btn-confirm').click()
    await failed(page)
    await expect(page.locator('.event-title')).toHaveValue('Keep me')
    expect(await api.list('events')).toHaveLength(1)
  })

  test('says that the server is not reachable when the events cannot be loaded, and recovers with Try again', async ({ page }) => {
    await api.create('events', { title: 'Loaded later', date: '2026-12-11', note: '' })
    await page.route('**/events', route => route.abort())
    await openApp(page, { waitFor: '.load-error' })
    await expect(page.getByRole('alert')).toContainText("Can't reach the server")

    await page.unroute('**/events')
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.locator('.load-error')).toHaveCount(0)
    await goTo(page, 'Calendar')
    await expect(page.locator('.event-title')).toHaveValue('Loaded later')
  })
})

test.describe('links', () => {
  async function openLinks(page) {
    await openApp(page)
    await goTo(page, 'Links')
    await expect(page.locator('.link-url')).toBeVisible()
  }

  test('keeps the form and says what to do when a link cannot be saved, then saves it', async ({ page }) => {
    await openLinks(page)
    const unblock = await block(page, 'links')

    await page.locator('.link-url').fill('https://example.org/docs')
    await page.locator('.link-title').fill('Docs')
    await page.getByRole('button', { name: 'Save link' }).click()
    await expect(page.locator('.check')).toContainText('Could not save')
    await failed(page)
    await expect(page.locator('.link-url')).toHaveValue('https://example.org/docs')
    await expect(page.locator('.link-title')).toHaveValue('Docs')
    await expect(page.locator('.row')).toHaveCount(0)

    await unblock()
    await page.getByRole('button', { name: 'Save link' }).click()
    await expect(page.locator('.row')).toHaveCount(1)
    await expect(page.locator('.check')).not.toContainText('Could not save')
    await expect.poll(async () => (await api.list('links')).map(l => l.title)).toEqual(['Docs'])
  })

  test('keeps a link that could not be deleted', async ({ page }) => {
    await api.create('links', { title: 'Keep me', url: 'https://example.org/', note: '', collection: '' })
    await openLinks(page)
    await block(page, 'links')

    await page.locator('.row').hover()
    await page.getByRole('button', { name: 'Delete Keep me' }).click()
    await page.locator('.btn-confirm').click()
    await failed(page)
    await expect(page.locator('.row')).toHaveCount(1)
    expect(await api.list('links')).toHaveLength(1)
  })

  test('says that the server is not reachable when the links cannot be loaded, and recovers with Try again', async ({ page }) => {
    await api.create('links', { title: 'Loaded later', url: 'https://example.org/', note: '', collection: '' })
    await page.route('**/links', route => route.abort())
    await openApp(page, { waitFor: '.load-error' })
    await expect(page.getByRole('alert')).toContainText("Can't reach the server")

    await page.unroute('**/links')
    await page.getByRole('button', { name: 'Try again' }).click()
    await goTo(page, 'Links')
    await expect(page.locator('.link-a')).toHaveText('Loaded later')
  })
})

test.describe('todos with due dates', () => {
  async function openTodos(page) {
    await openApp(page)
    await goTo(page, 'Todos')
    await expect(page.locator('.new-input')).toBeVisible()
  }

  test('keeps a new todo with its date in the form when it cannot be saved', async ({ page }) => {
    await openTodos(page)
    const unblock = await block(page, 'todos')

    await page.locator('.new-input').fill('Pay rent')
    await page.locator('.new-due').fill('2026-12-31')
    await page.locator('.add-btn').click()
    await failed(page)
    await expect(page.locator('.new-input')).toHaveValue('Pay rent')
    await expect(page.locator('.new-due')).toHaveValue('2026-12-31')
    expect(await api.list('todos')).toHaveLength(0)

    await unblock()
    await page.locator('.add-btn').click()
    await saved(page)
    await expect.poll(async () => (await api.list('todos'))[0]).toMatchObject({ title: 'Pay rent', due: '2026-12-31' })
  })

  test('offers Retry when a due date cannot be saved', async ({ page }) => {
    await api.create('todos', { title: 'Call the plumber' })
    await openTodos(page)
    const unblock = await block(page, 'todos')

    await setDate(page.locator('.todo-item .todo-due'), '2026-12-05')
    await failed(page)
    await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible()
    expect((await api.list('todos'))[0].due).toBeNull()

    await unblock()
    await page.getByRole('button', { name: 'Retry' }).click()
    await saved(page)
    await expect.poll(async () => (await api.list('todos'))[0].due).toBe('2026-12-05')
  })
})

test.describe('an item that was deleted in another tab', () => {
  test('says so when it is changed, offers no Retry, and the rest keeps working', async ({ page }) => {
    const gone = await api.create('events', { title: 'Dentist', date: '2026-12-11' })
    await api.create('events', { title: 'Haircut', date: '2026-12-11' })
    await openApp(page)
    await goTo(page, 'Calendar')
    await expect(page.locator('.event-title').first()).toBeVisible()

    await api.remove('events', gone.id) // the other tab deletes it
    await page.getByLabel('Title of Dentist').fill('Dentist at 9')
    await page.getByLabel('Title of Dentist').blur()

    await failed(page)
    await expect(page.locator('.save')).toContainText('the item no longer exists')
    await expect(page.locator('.save').getByRole('button', { name: 'Retry' })).toHaveCount(0)
    await page.locator('.save').getByRole('button', { name: 'Dismiss' }).click()
    await expect(page.locator('.save')).toBeHidden()

    // Another item still saves
    await page.getByLabel('Title of Haircut').fill('Haircut at 4')
    await page.getByLabel('Title of Haircut').blur()
    await saved(page)
    await expect.poll(async () => (await api.list('events')).map(e => e.title)).toEqual(['Haircut at 4'])
  })
})

test.describe('quick add', () => {
  test('keeps the dialog open and what was typed when the item cannot be saved, then adds it', async ({ page }) => {
    await openApp(page)
    const unblock = await block(page, 'todos')

    await page.keyboard.press('Alt+q')
    await page.locator('.qa-kind', { hasText: 'Todo' }).click()
    await page.locator('.qa-title').fill('Pay rent')
    await page.getByRole('dialog', { name: 'Quick add' }).getByRole('button', { name: 'Add' }).click()
    await expect(page.locator('.qa-status')).toContainText('Could not save')
    await expect(page.getByRole('dialog', { name: 'Quick add' })).toBeVisible()
    await expect(page.locator('.qa-title')).toHaveValue('Pay rent')
    expect(await api.list('todos')).toHaveLength(0)

    await unblock()
    await page.getByRole('dialog', { name: 'Quick add' }).getByRole('button', { name: 'Add' }).click()
    await expect(page.locator('.qa-status')).toHaveText('Added to Todos')
    await expect(page.locator('.qa-title')).toHaveValue('')
    await expect.poll(async () => (await api.list('todos')).map(t => t.title)).toEqual(['Pay rent'])
  })
})
