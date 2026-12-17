import { expect, test } from '@playwright/test'
import { api, goTo, openApp, resetData, seed, setTools } from './helpers'

// What happens at the edges: the same thing sent twice, very long text, and a reload in the middle of a dialog.
test.beforeEach(async () => {
  await resetData()
  await seed()
  await setTools(['notebook', 'drawing', 'todo', 'code', 'calendar', 'links'])
})

// The page must never grow sideways because of long text
const noSidewaysScroll = async (page) => {
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth
  }))
  expect(scroll).toBeLessThanOrEqual(client)
}

test.describe('the same thing sent twice', () => {
  test('a double click on the plus button adds one todo', async ({ page }) => {
    await openApp(page)
    await goTo(page, 'Todos')
    await page.locator('.new-input').fill('Water the plants')
    await page.locator('.add-btn').dblclick()

    await expect(page.locator('.todo-item:not(.done)')).toHaveCount(4)
    expect((await api.list('todos')).filter(t => t.title === 'Water the plants')).toHaveLength(1)
  })

  test('Enter pressed twice quickly adds one todo', async ({ page }) => {
    await openApp(page)
    await goTo(page, 'Todos')
    await page.locator('.new-input').fill('Call mum')
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter')

    await expect(page.locator('.todo-item:not(.done)')).toHaveCount(4)
    expect((await api.list('todos')).filter(t => t.title === 'Call mum')).toHaveLength(1)
  })

  test('a double click on Save link saves one link', async ({ page }) => {
    await openApp(page)
    await goTo(page, 'Links')
    await page.locator('.link-url').fill('https://example.com/once')
    await page.getByRole('button', { name: 'Save link' }).dblclick()

    await expect(page.locator('.row')).toHaveCount(1)
    expect(await api.list('links')).toHaveLength(1)
  })

  test('a double click on Add saves one event', async ({ page }) => {
    await openApp(page)
    await goTo(page, 'Calendar')
    await page.getByRole('button', { name: /^Agenda$/ }).click()
    const title = page.getByRole('textbox', { name: /title/i }).first()
    await title.fill('Dentist')
    await page.locator('.add-btn').dblclick()

    await expect.poll(async () => (await api.list('events')).length).toBeGreaterThan(0)
    expect((await api.list('events')).filter(e => e.title === 'Dentist')).toHaveLength(1)
  })
})

test.describe('very long text', () => {
  const LONG = 'x'.repeat(5000)

  test('a todo title is cut at 200 characters by the field and saved that way', async ({ page }) => {
    await openApp(page)
    await goTo(page, 'Todos')
    await page.locator('.new-input').fill(LONG)
    await expect(page.locator('.new-input')).toHaveValue('x'.repeat(200))
    await page.keyboard.press('Enter')

    await expect.poll(async () => (await api.list('todos')).some(t => t.title === 'x'.repeat(200))).toBe(true)
    await expect(page.locator('.todo-item:not(.done)')).toHaveCount(4)
    await noSidewaysScroll(page)
  })

  test('the server refuses a title above 200 characters and a text above 200,000', async () => {
    const post = (route, body) => fetch(`http://localhost:${process.env.E2E_API_PORT || 3181}/${route}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    })
    expect((await post('todos', { title: LONG })).status).toBe(400)
    expect((await post('entries', { title: 'ok', content: 'y'.repeat(200001) })).status).toBe(400)
    expect((await post('entries', { title: 'ok', content: 'y'.repeat(200000) })).status).toBe(200)
  })

  test('a note title of one 200 letter word does not widen the page or the list', async ({ page }) => {
    await api.create('entries', { title: LONG.slice(0, 200), content: '<p>text</p>', mode: 'richtext' })
    await openApp(page)
    await expect(page.locator('.item-list .item').first()).toBeVisible()
    await noSidewaysScroll(page)
    const item = await page.locator('.item-list .item').first().boundingBox()
    const list = await page.locator('.item-list').boundingBox()
    expect(item.width).toBeLessThanOrEqual(list.width + 1)
  })

  test('a long todo title with spaces wraps inside its page', async ({ page }) => {
    await api.create('todos', { title: 'word '.repeat(40) })
    await openApp(page)
    await goTo(page, 'Todos')
    await expect(page.locator('.todo-item').first()).toBeVisible()
    await noSidewaysScroll(page)
  })

  test('a link title is cut at 200 characters by the field, the server never sees more', async ({ page }) => {
    await openApp(page)
    await goTo(page, 'Links')
    await page.locator('.link-url').fill('https://example.com/long')
    await page.locator('.link-title').fill(LONG)
    await expect(page.locator('.link-title')).toHaveValue('x'.repeat(200))
    await page.getByRole('button', { name: 'Save link' }).click()
    await expect(page.locator('.row')).toHaveCount(1)
    expect((await api.list('links'))[0].title).toHaveLength(200)
  })

  test('a very long note is saved and the list still shows it', async ({ page }) => {
    const big = '<p>' + 'lorem ipsum '.repeat(15000) + '</p>'
    const entry = await api.create('entries', { title: 'Big', content: big, mode: 'richtext' })
    await openApp(page)
    await page.locator('.item-list .item', { hasText: 'Big' }).click()
    await expect(page.getByRole('textbox', { name: 'Entry text' })).toContainText('lorem ipsum')
    expect((await api.list('entries')).find(e => e.id === entry.id).content).toBe(big)
  })
})

test.describe('a reload in the middle of a dialog', () => {
  test('the delete dialog is gone after a reload and nothing was deleted', async ({ page }) => {
    await openApp(page)
    await goTo(page, 'Todos')
    await page.locator('.todo-item').first().getByRole('button', { name: /delete/i }).click()
    await expect(page.locator('.modal-title')).toBeVisible()

    await page.reload()
    await expect(page.locator('.pg-body').first()).toBeVisible()
    await expect(page.locator('.modal-title')).toHaveCount(0)
    expect(await api.list('todos')).toHaveLength(5)
  })

  test('the Back button of the browser does not lose the saved data', async ({ page }) => {
    await openApp(page)
    await goTo(page, 'Todos')
    await page.locator('.new-input').fill('Keep me')
    await page.keyboard.press('Enter')
    await expect.poll(async () => (await api.list('todos')).some(t => t.title === 'Keep me')).toBe(true)

    await page.goBack().catch(() => {})
    await page.goto('/')
    await expect(page.locator('.pg-body').first()).toBeVisible()
    expect((await api.list('todos')).some(t => t.title === 'Keep me')).toBe(true)
  })
})
