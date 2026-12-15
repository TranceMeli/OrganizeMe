import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { api, openApp, resetData, seed, setTools, shot } from './helpers'

const tabNames = (page) => page.locator('.tab:not(.tab-tools)').evaluateAll(tabs => tabs.map(t => t.getAttribute('aria-label')))
const start = (page) => page.getByRole('button', { name: 'Start writing' })

async function openNewDiary(page) {
  await resetData({ newDiary: true })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Welcome' })).toBeVisible()
}

test.describe('welcome page', () => {
  test('shows for an empty diary, with Notebook and Todos chosen and no tabs', async ({ page }) => {
    await openNewDiary(page)

    await expect(page.getByRole('checkbox', { name: /Notebook/ })).toBeChecked()
    await expect(page.getByRole('checkbox', { name: /Todos/ })).toBeChecked()
    await expect(page.getByRole('checkbox', { name: /Drawing/ })).not.toBeChecked()
    await expect(page.locator('.tabs')).toHaveCount(0)
    await shot(page, 'welcome')
  })

  test('puts the name OrganizeMe in a box, and only on the welcome page', async ({ page }) => {
    await openNewDiary(page)
    const title = page.getByRole('heading', { name: 'OrganizeMe', level: 1 })
    await expect(title).toHaveClass(/boxed/)
    const style = await title.evaluate(el => { const c = getComputedStyle(el); return { border: c.borderTopWidth, background: c.backgroundColor, radius: c.borderTopLeftRadius } })
    expect(parseFloat(style.border)).toBeGreaterThanOrEqual(2)
    expect(style.background).not.toBe('rgba(0, 0, 0, 0)')
    expect(parseFloat(style.radius)).toBeGreaterThan(0)

    await start(page).click()
    await expect(page.getByRole('heading', { name: 'OrganizeMe', level: 1 })).not.toHaveClass(/boxed/)
  })

  test('creates the tabs of the choice, opens the first tool and invites the first entry', async ({ page }) => {
    await openNewDiary(page)
    await page.getByRole('checkbox', { name: /Notebook/ }).uncheck()
    await page.getByRole('checkbox', { name: /Code/ }).check()
    await start(page).click()

    expect(await tabNames(page)).toEqual(['Todos', 'Code'])
    await expect(page.locator('.book')).toHaveAttribute('data-tool', 'todo')
    await page.waitForResponse(r => r.url().endsWith('/settings') && r.request().method() === 'PUT')
    expect((await api.get('settings')).tools).toMatchObject({ enabled: ['todo', 'code'], welcomed: true })
  })

  test('a starter set replaces the choice', async ({ page }) => {
    await openNewDiary(page)
    await page.getByRole('button', { name: /Developer/ }).click()
    await expect(page.getByRole('checkbox', { name: /Code/ })).toBeChecked()
    await expect(page.getByRole('checkbox', { name: /Drawing/ })).not.toBeChecked()
    await start(page).click()
    expect((await tabNames(page)).sort()).toEqual(['Code', 'Notebook', 'Todos'])
  })

  test('cannot start with nothing chosen', async ({ page }) => {
    await openNewDiary(page)
    await page.getByRole('checkbox', { name: /Notebook/ }).uncheck()
    await page.getByRole('checkbox', { name: /Todos/ }).uncheck()

    await expect(start(page)).toBeDisabled()
    await expect(page.getByText('Choose at least one tool to begin.')).toBeVisible()
  })

  test('is not shown again after a reload', async ({ page }) => {
    await openNewDiary(page)
    await start(page).click()
    await page.waitForResponse(r => r.url().endsWith('/settings') && r.request().method() === 'PUT')

    await page.reload()
    await page.waitForSelector('.tab')
    await expect(page.getByRole('heading', { name: 'Welcome' })).toHaveCount(0)
    expect(await tabNames(page)).toEqual(['Notebook', 'Todos'])
  })

  test('is never shown for a diary that has been welcomed', async ({ page }) => {
    await resetData()
    await seed()
    await openApp(page)
    await expect(page.getByRole('heading', { name: 'Welcome' })).toHaveCount(0)
  })

  test('a diary that already has content and settings goes straight to the book', async ({ page }) => {
    await resetData({ newDiary: true })
    await seed()
    await setTools(['notebook', 'drawing', 'todo', 'code'])
    await openApp(page)
    await expect(page.getByRole('heading', { name: 'Welcome' })).toHaveCount(0)
  })

  test('shows the error banner, not the welcome page, when the server cannot be reached', async ({ page }) => {
    await resetData({ newDiary: true })
    await page.route('**/settings', route => route.abort())
    await page.goto('/')
    await expect(page.locator('.load-error')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Welcome' })).toHaveCount(0)
  })

  test('is a single column on a narrow screen', async ({ page }) => {
    await page.setViewportSize({ width: 420, height: 820 })
    await openNewDiary(page)

    const [left, right] = await Promise.all([
      page.locator('.welcome .pg').first().boundingBox(),
      page.locator('.welcome .pg.right').boundingBox()
    ])
    expect(right.y).toBeGreaterThan(left.y)
    await shot(page, 'welcome-narrow')
  })

  for (const night of [false, true]) {
    test(`has no accessibility violations in ${night ? 'night' : 'day'} mode`, async ({ page, browserName }) => {
      // Firefox crashes its page while axe scans the welcome page in night mode (every time, also on
      // its own). Chromium scans the same page, and Firefox scans the day mode and every other page.
      test.skip(night && browserName === 'firefox', 'The Firefox page crashes during this scan')
      await openNewDiary(page)
      if (night) await page.getByLabel('Night mode').check()
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .exclude('.vue-devtools__anchor')
        .analyze()
      expect(violations, violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`).join('\n')).toEqual([])
    })
  }

  test('has no accessibility violations on a narrow screen', async ({ page }) => {
    await page.setViewportSize({ width: 420, height: 820 })
    await openNewDiary(page)
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).exclude('.vue-devtools__anchor').analyze()
    expect(violations, violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ') + ' ' + n.failureSummary).join(' | ')}`).join('\n')).toEqual([])
  })

  test('works with the keyboard alone', async ({ page }) => {
    await openNewDiary(page)
    await page.getByRole('checkbox', { name: /Drawing/ }).focus()
    await page.keyboard.press('Space')
    await expect(page.getByRole('checkbox', { name: /Drawing/ })).toBeChecked()

    await start(page).focus()
    await page.keyboard.press('Enter')
    expect(await tabNames(page)).toEqual(['Notebook', 'Drawing', 'Todos'])
  })
})
