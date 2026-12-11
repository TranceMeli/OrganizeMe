import { expect, test } from '@playwright/test'
import { api, goTo, openApp, resetData, seed, setTools, shot } from './helpers'

test.beforeEach(async () => { await resetData() })

const tabNames = (page) => page.locator('.tab').evaluateAll(tabs => tabs.map(t => t.getAttribute('aria-label')))

test.describe('the tools of a diary', () => {
  test('shows all four tools while nothing has been chosen', async ({ page }) => {
    await seed()
    await openApp(page)
    expect(await tabNames(page)).toEqual(['Notebook', 'Drawing', 'Todos', 'Code'])
  })

  test('shows only the saved tools, in the saved order', async ({ page }) => {
    await seed()
    await setTools(['todo', 'code'], { order: ['code', 'todo', 'notebook', 'drawing'] })
    await openApp(page)

    expect(await tabNames(page)).toEqual(['Code', 'Todos'])
    await expect(page.locator('.book')).toHaveAttribute('data-tool', 'code')
    await shot(page, 'tools-two-chosen')
  })

  test('does not ask the server for the data of a hidden tool', async ({ page }) => {
    await seed()
    await setTools(['todo'])
    const asked = []
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (/^\/(entries|drawings|todos|snippets|settings)$/.test(path)) asked.push(path)
    })

    await openApp(page, { waitFor: '.new-input' })
    await page.waitForLoadState('networkidle')

    expect(asked.sort()).toEqual(['/settings', '/todos'])
  })

  test('asks for the settings before it asks for any data', async ({ page }) => {
    await seed()
    const asked = []
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (/^\/(entries|drawings|todos|snippets|settings)$/.test(path)) asked.push(path)
    })

    await openApp(page)
    expect(asked[0]).toBe('/settings')
  })

  test('opens the first chosen tool when the one used last is hidden', async ({ page }) => {
    await seed()
    await setTools(['todo', 'code'])
    await page.addInitScript(() => localStorage.setItem('organizeme-ui', JSON.stringify({ tool: 'drawing' })))
    await openApp(page, { waitFor: '.new-input' })

    await expect(page.locator('.book')).toHaveAttribute('data-tool', 'todo')
  })

  test('keeps the shortcut digit of a tool, whatever its place among the tabs', async ({ page }) => {
    await seed()
    await setTools(['todo', 'code'])
    await openApp(page, { waitFor: '.new-input' })

    await page.keyboard.press('Alt+4')
    await expect(page.locator('.book')).toHaveAttribute('data-tool', 'code')
    await expect(page.locator('.tab[aria-label="Code"]')).toHaveAttribute('aria-keyshortcuts', 'Alt+4')
  })

  test('ignores the shortcut of a hidden tool', async ({ page }) => {
    await seed()
    await setTools(['todo', 'code'])
    await openApp(page, { waitFor: '.new-input' })

    await page.keyboard.press('Alt+1')
    await page.keyboard.press('Alt+2')
    await expect(page.locator('.book')).toHaveAttribute('data-tool', 'todo')
  })

  test('keeps the data of a hidden tool and shows it again when the tool is back', async ({ page }) => {
    await seed()
    await setTools(['todo', 'code'])
    await openApp(page, { waitFor: '.new-input' })
    expect(await tabNames(page)).not.toContain('Notebook')
    expect(await api.list('entries')).toHaveLength(3)

    await setTools(['notebook', 'todo', 'code'])
    await page.reload()
    await page.waitForSelector('.pg-body')

    expect(await tabNames(page)).toEqual(['Notebook', 'Todos', 'Code'])
    await goTo(page, 'Notebook')
    await expect(page.locator('.pg-sub').nth(1)).toHaveText('3 entries')
  })

  test('ignores a tool in the settings that this version does not have', async ({ page }) => {
    await seed()
    await setTools(['calendar', 'todo'], { order: ['calendar', 'notebook', 'todo'] })
    await openApp(page, { waitFor: '.new-input' })

    expect(await tabNames(page)).toEqual(['Todos'])
  })

  test('uses the other tools when every saved tool is unknown', async ({ page }) => {
    await seed()
    await setTools(['links'], { order: ['links'] })
    await openApp(page)

    expect(await tabNames(page)).toEqual(['Notebook', 'Drawing', 'Todos', 'Code'])
  })

  test('works with a single tool', async ({ page }) => {
    await seed()
    await setTools(['code'])
    await openApp(page, { waitFor: '.monaco-editor' })

    expect(await tabNames(page)).toEqual(['Code'])
    await goTo(page, 'Code')
  })
})

test.describe('when the settings cannot be loaded', () => {
  test('shows the tabs of the last known settings together with the error banner', async ({ page }) => {
    await seed()
    await setTools(['todo', 'code'])
    await openApp(page, { waitFor: '.new-input' })

    await page.route('**/settings', route => route.abort())
    await page.reload()
    await page.addStyleTag({ content: '.vue-devtools__anchor{display:none!important}' })

    await expect(page.locator('.load-error')).toBeVisible()
    expect(await tabNames(page)).toEqual(['Todos', 'Code'])
  })

  test('recovers with Try again', async ({ page }) => {
    await seed()
    await page.route('**/settings', route => route.abort())
    await page.goto('/')
    await expect(page.locator('.load-error')).toBeVisible()

    await page.unroute('**/settings')
    await page.getByRole('button', { name: 'Try again' }).click()

    await expect(page.locator('.load-error')).toHaveCount(0)
    await expect(page.locator('.editor')).toBeVisible()
  })

  test('starts with the default tools when the saved copy is damaged', async ({ page }) => {
    await seed()
    await page.addInitScript(() => localStorage.setItem('organizeme-tools', '{"order": ['))
    await openApp(page)

    expect(await tabNames(page)).toEqual(['Notebook', 'Drawing', 'Todos', 'Code'])
  })
})
