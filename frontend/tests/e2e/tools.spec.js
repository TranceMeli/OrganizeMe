import { expect, test } from '@playwright/test'
import { api, goTo, openApp, resetData, seed, setTools, shot } from './helpers'

test.beforeEach(async () => { await resetData() })

const tabNames = (page) => page.locator('.tab:not(.tab-tools)').evaluateAll(tabs => tabs.map(t => t.getAttribute('aria-label')))

test.describe('the tools of a diary', () => {
  test('shows all four tools for a diary that has all of them', async ({ page }) => {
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
    await setTools(['reminders', 'todo'], { order: ['reminders', 'notebook', 'todo'] })
    await openApp(page, { waitFor: '.new-input' })

    expect(await tabNames(page)).toEqual(['Todos'])
  })

  test('uses the other tools when every saved tool is unknown', async ({ page }) => {
    await seed()
    await setTools(['reminders'], { order: ['reminders'] })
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

const dialog = (page) => page.getByRole('dialog', { name: 'Your tools' })
const openDialog = (page) => page.getByRole('button', { name: 'Choose tools' }).click()

test.describe('choosing tools in the app', () => {
  test.beforeEach(async ({ page }) => {
    await seed()
    await openApp(page)
  })

  test('opens from the Tools tab and closes with Done', async ({ page }) => {
    await openDialog(page)
    await expect(dialog(page)).toBeVisible()
    await shot(page, 'tools-dialog')

    await dialog(page).getByRole('button', { name: 'Done' }).click()
    await expect(dialog(page)).toHaveCount(0)
  })

  test('closes with Escape and returns the focus to the Tools tab', async ({ page }) => {
    await openDialog(page)
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Choose tools' })).toBeFocused()
  })

  test('keeps the keyboard inside the dialog', async ({ page }) => {
    await openDialog(page)
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab')
      expect(await page.evaluate(() => !!document.activeElement.closest('[role="dialog"]'))).toBe(true)
    }
  })

  test('hides a tool, and the choice survives a reload because it is in the database', async ({ page }) => {
    await openDialog(page)
    await dialog(page).getByRole('switch', { name: 'Show Drawing' }).click()
    await expect(page.locator('.tab[aria-label="Drawing"]')).toHaveCount(0)

    await page.waitForResponse(r => r.url().endsWith('/settings') && r.request().method() === 'PUT')
    expect((await api.get('settings')).tools.enabled).toEqual(['notebook', 'todo', 'code'])

    await page.reload()
    await page.waitForSelector('.pg-body')
    expect(await tabNames(page)).toEqual(['Notebook', 'Todos', 'Code'])
  })

  test('shows a hidden tool again with its data untouched', async ({ page }) => {
    const before = (await api.list('todos')).length
    await openDialog(page)
    await dialog(page).getByRole('switch', { name: 'Show Todos' }).click()
    await dialog(page).getByRole('switch', { name: 'Show Todos' }).click()
    await dialog(page).getByRole('button', { name: 'Done' }).click()

    await goTo(page, 'Todos')
    expect((await api.list('todos')).length).toBe(before)
    await expect(page.locator('.todo-item').first()).toBeVisible()
  })

  test('locks the last tool and explains it', async ({ page }) => {
    await openDialog(page)
    for (const name of ['Drawing', 'Todos', 'Code']) await dialog(page).getByRole('switch', { name: `Show ${name}` }).click()

    await expect(dialog(page).getByRole('switch', { name: 'Show Notebook' })).toBeDisabled()
    await expect(dialog(page)).toContainText('At least one tool has to stay in your book')
    expect(await tabNames(page)).toEqual(['Notebook'])
  })

  test('reorders the tabs with the buttons, using only the keyboard', async ({ page }) => {
    await openDialog(page)
    await dialog(page).getByRole('button', { name: 'Move Notebook down' }).focus()
    await page.keyboard.press('Enter')

    expect(await tabNames(page)).toEqual(['Drawing', 'Notebook', 'Todos', 'Code'])
    await expect(dialog(page).getByRole('button', { name: 'Move Notebook down' })).toBeFocused()

    await page.waitForResponse(r => r.url().endsWith('/settings') && r.request().method() === 'PUT')
    await page.reload()
    await page.waitForSelector('.pg-body')
    expect(await tabNames(page)).toEqual(['Drawing', 'Notebook', 'Todos', 'Code'])
  })

  test('applies a starter set', async ({ page }) => {
    await openDialog(page)
    await dialog(page).getByRole('button', { name: /Developer/ }).click()
    expect((await tabNames(page)).sort()).toEqual(['Code', 'Notebook', 'Todos'])
    await expect(dialog(page).getByRole('button', { name: /Developer/ })).toHaveAttribute('aria-pressed', 'true')

    await dialog(page).getByRole('button', { name: /Everything/ }).click()
    expect(await tabNames(page)).toEqual(['Notebook', 'Drawing', 'Todos', 'Code', 'Calendar', 'Links'])
  })

  test('a tool switched on later loads its data', async ({ page }) => {
    await openDialog(page)
    await dialog(page).getByRole('switch', { name: 'Show Todos' }).click()
    await dialog(page).getByRole('switch', { name: 'Show Todos' }).click()
    await dialog(page).getByRole('button', { name: 'Done' }).click()
    await goTo(page, 'Todos')
    await expect(page.locator('.new-input')).toBeVisible()
  })

  test('shortcuts follow the tools that are shown', async ({ page }) => {
    await openDialog(page)
    await dialog(page).getByRole('switch', { name: 'Show Drawing' }).click()
    await dialog(page).getByRole('button', { name: 'Done' }).click()

    await page.keyboard.press('Alt+2')
    await expect(page.locator('.book')).toHaveAttribute('data-tool', 'notebook')
    await page.keyboard.press('Alt+3')
    await expect(page.locator('.book')).toHaveAttribute('data-tool', 'todo')
  })

  test('works in night mode', async ({ page }) => {
    await page.getByLabel('Night mode').check()
    await openDialog(page)
    await expect(dialog(page)).toBeVisible()
    await shot(page, 'tools-dialog-night')
  })

  test('becomes a bottom sheet on a narrow screen', async ({ page }) => {
    await page.setViewportSize({ width: 420, height: 820 })
    await openDialog(page)

    const box = await dialog(page).boundingBox()
    expect(box.width).toBeGreaterThan(400)
    expect(box.y + box.height).toBeGreaterThan(800)
    await shot(page, 'tools-dialog-narrow')
  })

  test('the tab column has the Tools tab below the tools', async ({ page }) => {
    const tools = await page.locator('.tab[aria-label="Code"]').boundingBox()
    const tab = await page.getByRole('button', { name: 'Choose tools' }).boundingBox()
    expect(tab.y).toBeGreaterThan(tools.y + tools.height - 1)
  })

  test('on a narrow screen the Tools tab is the last one in the bar', async ({ page }) => {
    await page.setViewportSize({ width: 420, height: 820 })
    const last = await page.locator('.tabs .tab').last().getAttribute('aria-label')
    expect(last).toBe('Choose tools')
  })
})
