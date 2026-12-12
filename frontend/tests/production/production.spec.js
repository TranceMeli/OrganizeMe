import path from 'node:path'
import { expect, test } from '@playwright/test'
import { api, goTo, openApp, openNotebook, resetData, savedIndicator, seed, setTools, shot } from '../e2e/helpers'

// These tests run against the production build, not the dev server.

const WEB = `http://localhost:${process.env.E2E_WEB_PORT}`
const API = `http://localhost:${process.env.E2E_API_PORT}`

test.beforeEach(async () => { await resetData() })

test.describe('production build', () => {
  test('starts, loads the data and shows the diary', async ({ page }) => {
    await seed()
    await openNotebook(page)

    await expect(page).toHaveTitle('OrganizeMe')
    await expect(page.locator('.pg-head h2').first()).toHaveText('Today')
    await expect(page.locator('.tab:not(.tab-tools)')).toHaveCount(4)
    await shot(page, 'production-notebook')
  })

  test('works from the first entry to a saved page', async ({ page }) => {
    await openApp(page, { waitFor: '.empty-state' })
    await page.getByRole('button', { name: 'New entry' }).click()
    await page.locator('.editor .tiptap').click()
    await page.keyboard.type('Written in the production build')
    await savedIndicator(page)

    await expect.poll(async () => (await api.list('entries'))[0].content).toContain('production build')
    await page.reload()
    await expect(page.locator('.editor .tiptap')).toContainText('production build')
  })

  test('opens every tool without errors, requests to other hosts, or failed requests', async ({ page }) => {
    await seed()
    const outside = []
    const failed = []
    const errors = []
    page.on('request', request => {
      const url = request.url()
      if (!url.startsWith(WEB) && !url.startsWith(API) && !/^(data|blob|about):/.test(url)) outside.push(url)
    })
    page.on('response', response => { if (response.status() >= 400) failed.push(`${response.status()} ${response.url()}`) })
    page.on('console', message => { if (['error', 'warning'].includes(message.type())) errors.push(`${message.type()}: ${message.text()}`) })
    page.on('pageerror', error => errors.push(String(error)))

    await openNotebook(page)
    for (const tool of ['Drawing', 'Todos', 'Code', 'Notebook']) await goTo(page, tool)
    await page.waitForTimeout(500)

    expect(outside).toEqual([])
    expect(failed).toEqual([])
    expect(errors).toEqual([])
  })

  test('contains no development tooling', async ({ page }) => {
    await seed()
    await openNotebook(page)
    await expect(page.locator('[class*="vue-devtools"]')).toHaveCount(0)
    expect(await page.evaluate(() => typeof window.__VUE_DEVTOOLS_GLOBAL_HOOK__)).not.toBe('function')
  })

  test('serves scripts, styles and fonts with the right content types', async ({ page }) => {
    await seed()
    const types = new Map()
    page.on('response', response => {
      const url = new URL(response.url())
      if (url.origin !== WEB) return
      const extension = path.extname(url.pathname)
      if (extension) types.set(extension, response.headers()['content-type'])
    })
    await openNotebook(page)
    await goTo(page, 'Code')

    expect(types.get('.js')).toMatch(/javascript/)
    expect(types.get('.css')).toMatch(/text\/css/)
    expect(types.get('.woff2')).toMatch(/font\/woff2|application\/octet-stream|woff2/)
  })

  test('loads its bundled fonts', async ({ page }) => {
    await seed()
    await openNotebook(page)
    await page.evaluate(() => document.fonts.ready)
    const loaded = await page.evaluate(() => [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/"/g, '')))
    expect(loaded).toEqual(expect.arrayContaining(['Caveat', 'Nunito']))
  })

  test('opens the code editor with highlighting', async ({ page }) => {
    await seed()
    await openNotebook(page)
    await goTo(page, 'Code')
    await expect(page.locator('.monaco-editor')).toBeVisible()
    await expect(page.locator('.monaco-editor .view-lines')).toContainText('function fib(n)')
    await expect(page.locator('.code-preview code .hljs-keyword').first()).toBeVisible()
  })

  test('works when local storage is blocked', async ({ page }) => {
    await seed()
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError') } })
    })
    await openNotebook(page)

    await goTo(page, 'Todos')
    await page.getByLabel('Night mode').check()
    await expect(page.locator('.layout')).toHaveClass(/dark/)
    await expect(page.locator('.todo-item').first()).toBeVisible()
  })

  test('remembers the night mode and the tool in the real storage', async ({ page }) => {
    await seed()
    await openNotebook(page)
    await goTo(page, 'Todos')
    await page.getByLabel('Night mode').check()

    await page.reload()
    await expect(page.locator('.layout')).toHaveClass(/dark/)
    await expect(page.locator('.book')).toHaveAttribute('data-tool', 'todo')
  })

  test('keeps the JavaScript of the first page within its size budget', async ({ page }) => {
    // A guard against a dependency that suddenly doubles the download. Raise it on purpose if needed.
    // Only the notebook is open, so Monaco, highlight.js and the other tools are not part of it.
    await seed()
    const sizes = []
    page.on('response', response => {
      if (response.url().startsWith(WEB) && /\.js(\?|$)/.test(response.url())) sizes.push(response.body().then(body => body.length))
    })
    await openNotebook(page)
    await page.waitForLoadState('networkidle')

    const bytes = (await Promise.all(sizes)).reduce((sum, size) => sum + size, 0)
    expect(bytes, `the first page loads ${(bytes / 1e6).toFixed(2)} MB of JavaScript`).toBeLessThan(1_500_000)
  })

  test('downloads the code editor only when the Code tool is opened', async ({ page }) => {
    await seed()
    const files = []
    page.on('request', request => { if (/\.js(\?|$)/.test(request.url())) files.push(request.url().split('/').pop()) })

    await openNotebook(page)
    await page.waitForLoadState('networkidle')
    const before = files.join(' ')
    expect(before, 'Monaco must not be part of the first page').not.toMatch(/monaco|editor\.api|\.worker|CodeEditor|CodePreview/i)

    await goTo(page, 'Code')
    await expect(page.locator('.monaco-editor')).toBeVisible()
    expect(files.join(' ')).toMatch(/CodeEditor/)
  })

  test('never downloads the code editor for a diary without the Code tool', async ({ page }) => {
    await seed()
    await setTools(['notebook', 'todo'])
    const files = []
    page.on('request', request => { if (/\.js(\?|$)/.test(request.url())) files.push(request.url().split('/').pop()) })

    await openNotebook(page)
    await goTo(page, 'Todos')
    await page.waitForLoadState('networkidle')

    await expect(page.locator('.tab[aria-label="Code"]')).toHaveCount(0)
    expect(files.join(' ')).not.toMatch(/monaco|editor\.api|\.worker|CodeEditor|CodePreview/i)
  })

  test('starts Monaco with a worker instead of freezing the page', async ({ page }) => {
    await seed()
    const workers = []
    page.on('worker', worker => workers.push(worker.url()))
    await openNotebook(page)
    await goTo(page, 'Code')
    await expect(page.locator('.monaco-editor')).toBeVisible()
    await expect.poll(() => workers.length).toBeGreaterThan(0)
  })
})

// The tools that came with the tool selection are loaded lazily. A missing file in the build would
// only show when the tool is opened, so each of them is opened here.
const ALL_TOOLS = ['notebook', 'drawing', 'todo', 'code', 'calendar', 'links']

function watchTheBuild(page) {
  const seen = { outside: [], failed: [], errors: [] }
  page.on('request', request => {
    const url = request.url()
    if (!url.startsWith(WEB) && !url.startsWith(API) && !/^(data|blob|about):/.test(url)) seen.outside.push(url)
  })
  page.on('response', response => { if (response.status() >= 400) seen.failed.push(`${response.status()} ${response.url()}`) })
  page.on('console', message => { if (['error', 'warning'].includes(message.type())) seen.errors.push(`${message.type()}: ${message.text()}`) })
  page.on('pageerror', error => seen.errors.push(String(error)))
  return seen
}

const today = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

test.describe('production build: the tools of the tool selection', () => {
  test('opens all six tools with their data, without errors, requests to other hosts, or failed requests', async ({ page }) => {
    await seed()
    await api.create('events', { title: 'Team meeting', date: today(), time: '09:00', end_time: '10:00', note: '' })
    await api.create('links', { title: 'Example docs', url: 'https://example.org/docs', note: '', collection: 'Work' })
    await api.create('todos', { title: 'Pay rent', due: '2000-01-01' })
    await setTools(ALL_TOOLS)
    const seen = watchTheBuild(page)

    await openNotebook(page)
    await expect(page.locator('.tab:not(.tab-tools)')).toHaveCount(6)
    for (const tool of ['Drawing', 'Todos', 'Code', 'Calendar', 'Links', 'Notebook']) await goTo(page, tool)

    await goTo(page, 'Todos')
    await expect(page.locator('.due-chip').first()).toContainText('Overdue')
    await goTo(page, 'Calendar')
    await expect(page.locator('.event-title')).toHaveValue('Team meeting')
    await goTo(page, 'Links')
    await expect(page.locator('.link-a')).toHaveText('Example docs')
    await expect(page.locator('.link-a')).toHaveAttribute('rel', 'noopener noreferrer')

    // The views of the calendar are separate pieces of code
    await goTo(page, 'Calendar')
    for (const view of ['Week', 'Agenda', 'Month']) await page.getByRole('group', { name: 'View' }).getByRole('button', { name: view }).click()
    await page.waitForTimeout(500)

    expect(seen.outside).toEqual([])
    expect(seen.failed).toEqual([])
    expect(seen.errors).toEqual([])
  })

  test('opens quick add, search, the shortcut list and the Tools dialog', async ({ page }) => {
    await seed()
    await api.create('events', { title: 'Team meeting', date: today(), note: '' })
    await setTools(ALL_TOOLS)
    const seen = watchTheBuild(page)
    await openNotebook(page)

    await page.keyboard.press('Alt+q')
    await expect(page.getByRole('dialog', { name: 'Quick add' })).toBeVisible()
    await page.locator('.qa-kind', { hasText: 'Todo' }).click()
    await page.locator('.qa-title').fill('Added in the build')
    await page.keyboard.press('Enter')
    await expect(page.locator('.qa-status')).toHaveText('Added to Todos')
    await page.keyboard.press('Escape')
    await expect.poll(async () => (await api.list('todos')).map(t => t.title)).toContain('Added in the build')

    await page.keyboard.press('Alt+s')
    await page.locator('.sd-input').fill('meeting')
    await expect(page.locator('.sd-tool')).toHaveText(['Calendar'])
    await page.locator('.sd-result').click()
    await expect(page.locator('.book')).toHaveAttribute('data-tool', 'calendar')

    await page.keyboard.press('Shift+?')
    await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible()
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: 'Choose tools' }).click()
    const dialog = page.getByRole('dialog', { name: 'Your tools' })
    await dialog.getByRole('switch', { name: 'Show Links' }).click()
    await expect(page.locator('.tab[aria-label="Links"]')).toHaveCount(0)
    await dialog.getByRole('button', { name: 'Done' }).click()
    await expect.poll(async () => (await api.get('settings')).tools.enabled).not.toContain('links')
    await page.waitForTimeout(300)

    expect(seen.outside).toEqual([])
    expect(seen.failed).toEqual([])
    expect(seen.errors).toEqual([])
  })

  test('shows the welcome page of a new diary and starts with a starter set', async ({ page }) => {
    await resetData({ newDiary: true })
    const seen = watchTheBuild(page)
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Welcome' })).toBeVisible()
    await page.getByRole('button', { name: /Planner/ }).click()
    await page.getByRole('button', { name: 'Start writing' }).click()
    await expect(page.locator('.tab:not(.tab-tools)')).toHaveCount(3)
    await expect.poll(async () => (await api.get('settings')).tools).toMatchObject({ enabled: ['notebook', 'todo', 'calendar'], welcomed: true })
    await page.waitForTimeout(300)

    expect(seen.outside).toEqual([])
    expect(seen.failed).toEqual([])
    expect(seen.errors).toEqual([])
  })
})
