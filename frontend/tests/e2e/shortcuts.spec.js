import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { goTo, openNotebook, resetData, seed, setTools, shot, openApp } from './helpers'

test.use({ timezoneId: 'Europe/Vienna', locale: 'en-US' })

test.beforeEach(async () => { await resetData() })

const dialog = (page) => page.getByRole('dialog', { name: 'Keyboard shortcuts' })
const rows = (page) => dialog(page).locator('tbody tr')

test.describe('keyboard shortcut help', () => {
  test('opens with the help button and shows the shortcuts of the shown tools', async ({ page }) => {
    await openApp(page)
    await page.getByRole('button', { name: 'Keyboard shortcuts' }).click()
    await expect(dialog(page)).toBeVisible()
    await expect(rows(page).locator('td:first-child')).toHaveText(['Alt+1', 'Alt+2', 'Alt+3', 'Alt+4', 'Alt+N', 'Alt+Q', 'Alt+S', '?', 'Esc'])
    await expect(rows(page).first()).toContainText('Open Notebook')
    await shot(page, 'shortcuts')
  })

  test('opens with the question mark, closes with Escape and gives the focus back', async ({ page }) => {
    await openApp(page)
    await page.getByRole('button', { name: 'Keyboard shortcuts' }).focus()
    await page.keyboard.press('Shift+?')
    await expect(dialog(page)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Close', exact: true })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Keyboard shortcuts' })).toBeFocused()
  })

  test('does not open while typing a question mark into a note', async ({ page }) => {
    await seed()
    await openNotebook(page)
    await page.locator('.title-input').fill('Why')
    await page.locator('.title-input').press('Shift+?')
    await expect(dialog(page)).toHaveCount(0)
    await expect(page.locator('.title-input')).toHaveValue('Why?')
  })

  test('follows the tools that are shown', async ({ page }) => {
    await setTools(['notebook', 'calendar'])
    await openApp(page)
    await page.keyboard.press('Shift+?')
    await expect(rows(page).locator('td:first-child')).toHaveText(['Alt+1', 'Alt+5', 'Alt+N', 'Alt+Q', 'Alt+S', '?', 'Esc'])
  })

  test('shows the shortcut in the tooltip of quick add and search', async ({ page }) => {
    await openApp(page)
    await expect(page.getByRole('button', { name: 'Quick add' })).toHaveAttribute('title', 'Quick add (Alt+Q)')
    await expect(page.getByRole('button', { name: 'Search all tools' })).toHaveAttribute('title', 'Search all tools (Alt+S)')
  })

  test('is not offered on the welcome page', async ({ page }) => {
    await resetData({ newDiary: true })
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Welcome' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Keyboard shortcuts' })).toHaveCount(0)
    await page.keyboard.press('Shift+?')
    await expect(dialog(page)).toHaveCount(0)
  })

  for (const [name, prepare] of [
    ['day mode', async () => {}],
    ['night mode', async (page) => { await page.getByLabel('Night mode').check() }],
    ['a narrow screen', async (page) => { await page.setViewportSize({ width: 420, height: 820 }) }]
  ]) {
    test(`has no accessibility violations in ${name}`, async ({ page }) => {
      await openApp(page)
      await prepare(page)
      await goTo(page, 'Notebook')
      await page.getByRole('button', { name: 'Keyboard shortcuts' }).click()
      await expect(dialog(page)).toBeVisible()
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .exclude('.vue-devtools__anchor').analyze()
      expect(violations, violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`).join('\n')).toEqual([])
    })
  }
})
