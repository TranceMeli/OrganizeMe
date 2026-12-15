import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { api, openApp, resetData, setTools, shot } from './helpers'

// The book can be closed with the corner at the bottom left. The front cover is plain brown
// leather with the name in capitals. It always opens at the start, and a click opens it again.
test.use({ timezoneId: 'Europe/Vienna', locale: 'en-US', viewport: { width: 1400, height: 800 } })

test.beforeEach(async ({ page }) => {
  await resetData()
  await setTools(['notebook', 'drawing', 'todo', 'code'])
  await api.create('entries', { title: 'First entry', content: '<p>Hello</p>', mode: 'richtext' })
  await openApp(page)
  await expect(page.locator('.item-list .item')).toHaveCount(1)
})

const fold = (page) => page.getByRole('button', { name: 'Close the book' })
const cover = (page) => page.getByRole('button', { name: /open the book/i })
// The cover swings shut for half a second; measuring starts when it has stopped
const closeBook = async (page) => {
  await fold(page).click()
  await expect(cover(page)).toBeVisible()
  await expect(cover(page)).toHaveCSS('transform', 'none')
}

test.describe('closing the book', () => {
  test('has a corner at the bottom left that is open at the start, with no cover', async ({ page }) => {
    await expect(fold(page)).toBeVisible()
    await expect(cover(page)).toHaveCount(0)
    const book = await page.locator('.book').boundingBox()
    const corner = await fold(page).boundingBox()
    expect(corner.x).toBeLessThan(book.x + 40)
    expect(corner.y + corner.height).toBeGreaterThan(book.y + book.height - 40)
  })

  test('shows a plain brown cover with the name in capitals in the middle', async ({ page }) => {
    await closeBook(page)
    await expect(page.locator('.front-title')).toHaveText('ORGANIZEME')

    const book = await page.locator('.book').boundingBox()
    const front = await cover(page).boundingBox()
    // One cover, not two pages: half as wide as the open book, in the middle, as tall as the book
    expect(Math.abs(front.width - book.width / 2)).toBeLessThan(3)
    expect(Math.abs(front.x + front.width / 2 - (book.x + book.width / 2))).toBeLessThan(3)
    expect(Math.abs(front.height - book.height)).toBeLessThan(3)
    expect(front.width).toBeLessThan(front.height)
    const title = await page.locator('.front-title').boundingBox()
    expect(Math.abs(title.x + title.width / 2 - (front.x + front.width / 2))).toBeLessThan(6)
    expect(Math.abs(title.y + title.height / 2 - (front.y + front.height / 2))).toBeLessThan(6)

    // brown, and rough: the colour varies from pixel to pixel
    const [r, g, b] = await cover(page).evaluate(el => getComputedStyle(el).backgroundColor.match(/\d+/g).map(Number))
    expect(r).toBeGreaterThan(g)
    expect(g).toBeGreaterThan(b)
    expect(await cover(page).evaluate(el => getComputedStyle(el).backgroundImage)).toContain('data:image/svg+xml')
    await expect.poll(() => page.locator('.book-inner').evaluate(el => el.inert)).toBe(true)
    await shot(page, 'book-closed')
  })

  test('shows nothing of the pages, the binding or the tabs while it is closed', async ({ page }) => {
    await closeBook(page)
    for (const selector of ['.spread', '.cover-bar', '.tabs', '.ribbon', '.edge']) {
      await expect(page.locator(selector)).toBeHidden()
    }
    // the desk shows on both sides of the cover
    const book = await page.locator('.book').boundingBox()
    const front = await cover(page).boundingBox()
    const probeX = (book.x + front.x) / 2
    const pixel = await page.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x, y)).backgroundColor, [probeX, book.y + book.height / 2])
    expect(pixel).not.toBe('rgb(90, 59, 42)')
  })

  test('hides the pages from the keyboard and screen readers while it is closed', async ({ page }) => {
    await fold(page).click()
    await expect(cover(page)).toBeVisible()
    await expect.poll(() => page.locator('.book-inner').evaluate(el => el.inert)).toBe(true)
    await expect(page.getByRole('button', { name: 'Quick add' })).toHaveCount(0)
    await expect(fold(page)).toHaveCount(0)
    // Tab goes to the cover and then leaves the book, never to a page behind it
    await page.keyboard.press('Tab')
    await expect(cover(page)).toBeFocused()
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => !!document.activeElement.closest('.book-inner'))).toBe(false)
  })

  test('opens with a click, with Enter and with Space, and the pages are as they were', async ({ page }) => {
    await page.locator('.item', { hasText: 'First entry' }).click()
    await expect(page.locator('.title-input')).toHaveValue('First entry')

    await fold(page).click()
    await cover(page).click()
    await expect(cover(page)).toHaveCount(0)
    await expect(page.locator('.title-input')).toHaveValue('First entry')
    await expect.poll(() => page.locator('.book-inner').evaluate(el => el.inert)).toBe(false)

    for (const key of ['Enter', 'Space']) {
      await fold(page).click()
      await cover(page).focus()
      await page.keyboard.press(key)
      await expect(cover(page)).toHaveCount(0)
    }
  })

  test('can be closed with the keyboard', async ({ page }) => {
    await fold(page).focus()
    await page.keyboard.press('Enter')
    await expect(cover(page)).toBeVisible()
  })

  test('keeps the size of the book and the tool that was open', async ({ page }) => {
    await page.locator('.tab[aria-label="Todos"]').click()
    const before = await page.locator('.book').boundingBox()
    await fold(page).click()
    await cover(page).click()
    const after = await page.locator('.book').boundingBox()
    expect(after.width).toBeCloseTo(before.width, 0)
    expect(after.height).toBeCloseTo(before.height, 0)
    await expect(page.locator('.book')).toHaveAttribute('data-tool', 'todo')
  })

  test('starts open after a reload, even if it was closed', async ({ page }) => {
    await fold(page).click()
    await page.reload()
    await expect(fold(page)).toBeVisible()
    await expect(cover(page)).toHaveCount(0)
  })

  test('has no corner in the narrow layout, where the tools sit at the bottom', async ({ page }) => {
    await page.setViewportSize({ width: 600, height: 800 })
    await expect(fold(page)).toHaveCount(0)
  })
})

for (const night of [false, true]) {
  test(`the closed book has no accessibility problems (${night ? 'night' : 'day'})`, async ({ page }) => {
    test.skip(night && test.info().project.name === 'firefox', 'Firefox crashes in the axe scan of night mode pages')
    if (night) await page.getByLabel('Night mode').check({ force: true })
    // Scan when the cover has stopped moving and is fully opaque, not while it fades in
    await closeBook(page)
    await expect(cover(page)).toHaveCSS('opacity', '1')
    // The closed book is one button. The page structure (main area, heading) is behind the cover on purpose.
    const { violations } = await new AxeBuilder({ page }).disableRules(['landmark-one-main', 'page-has-heading-one']).analyze()
    expect(violations.map(v => `${v.id}: ${v.nodes.length}`)).toEqual([])
  })
}
