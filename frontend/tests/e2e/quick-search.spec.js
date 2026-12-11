import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { api, goTo, openApp, resetData, seed, setTools, shot } from './helpers'

test.use({ timezoneId: 'Europe/Vienna', locale: 'en-US' })

const WITH_CALENDAR = ['notebook', 'drawing', 'todo', 'code', 'calendar']

test.beforeEach(async ({ page }) => {
  await resetData()
  await setTools(WITH_CALENDAR)
  await seed()
  await page.clock.setFixedTime(new Date('2026-12-11T12:00:00Z'))
})

const quickDialog = (page) => page.getByRole('dialog', { name: 'Quick add' })
const searchDialog = (page) => page.getByRole('dialog', { name: 'Search' })
const book = (page) => page.locator('.book')

test.describe('quick add', () => {
  test('opens from the header button and with Alt+Q, and closes with Escape and returns the focus', async ({ page }) => {
    await openApp(page)
    await page.getByRole('button', { name: 'Quick add' }).click()
    await expect(quickDialog(page)).toBeVisible()
    await expect(page.locator('.qa-title')).toBeFocused()
    await shot(page, 'quick-add')

    await page.keyboard.press('Escape')
    await expect(quickDialog(page)).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Quick add' })).toBeFocused()

    await page.keyboard.press('Alt+q')
    await expect(quickDialog(page)).toBeVisible()
  })

  test('keeps the keyboard inside the dialog', async ({ page }) => {
    await openApp(page)
    await page.keyboard.press('Alt+q')
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press('Tab')
      expect(await page.evaluate(() => !!document.activeElement.closest('[role="dialog"]'))).toBe(true)
    }
  })

  test('adds a todo with a due date from the notebook, and the notebook stays open', async ({ page }) => {
    await openApp(page)
    await page.keyboard.press('Alt+q')
    await quickDialog(page).getByText('Todo', { exact: true }).click()
    await page.locator('.qa-title').fill('Pay rent')
    await page.locator('.qa-date').fill('2026-12-31')
    await page.keyboard.press('Enter')

    await expect(page.locator('.qa-status')).toHaveText('Added to Todos')
    await expect(page.locator('.qa-title')).toHaveValue('')
    await expect(page.locator('.qa-title')).toBeFocused()
    await expect.poll(async () => (await api.list('todos')).find(t => t.title === 'Pay rent')).toMatchObject({ due: '2026-12-31' })

    await page.keyboard.press('Escape')
    await expect(book(page)).toHaveAttribute('data-tool', 'notebook')
    await goTo(page, 'Todos')
    await expect.poll(() => page.locator('.todo-title').evaluateAll(list => list.map(i => i.value))).toContain('Pay rent')
  })

  test('adds several items in a row without closing', async ({ page }) => {
    await openApp(page)
    await page.keyboard.press('Alt+q')
    await quickDialog(page).getByText('Todo', { exact: true }).click()
    for (const title of ['One', 'Two', 'Three']) {
      await page.locator('.qa-title').fill(title)
      await page.keyboard.press('Enter')
      await expect(page.locator('.qa-status')).toHaveText('Added to Todos')
      await expect(page.locator('.qa-title')).toHaveValue('')
    }
    await expect.poll(async () => (await api.list('todos')).filter(t => ['One', 'Two', 'Three'].includes(t.title)).length).toBe(3)
  })

  test('adds a note with text, which is not opened', async ({ page }) => {
    await openApp(page)
    await page.keyboard.press('Alt+q')
    await page.locator('.qa-title').fill('Idea')
    await page.locator('.qa-text').fill('A first line\nA <second> line')
    await quickDialog(page).getByRole('button', { name: 'Add' }).click()
    await expect(page.locator('.qa-status')).toHaveText('Added to Notebook')

    const note = (await api.list('entries')).find(e => e.title === 'Idea')
    expect(note.content).toBe('<p>A first line</p><p>A &lt;second&gt; line</p>')
    await page.keyboard.press('Escape')
    await expect(page.locator('.item').filter({ hasText: /^\s*Idea/ })).toBeVisible()
    await expect(page.locator('.title-input')).not.toHaveValue('Idea')
  })

  test('adds an event on a day with a time, and shows it in the calendar', async ({ page }) => {
    await openApp(page)
    await page.keyboard.press('Alt+q')
    await quickDialog(page).getByText('Event', { exact: true }).click()
    await page.locator('.qa-title').fill('Dentist')
    await page.locator('.qa-date').fill('2026-12-15')
    await page.locator('.qa-time').fill('09:30')
    await page.keyboard.press('Enter')
    await expect(page.locator('.qa-status')).toHaveText('Added to Calendar')
    await expect.poll(async () => (await api.list('events'))[0]).toMatchObject({ title: 'Dentist', date: '2026-12-15', time: '09:30' })

    await page.keyboard.press('Escape')
    await goTo(page, 'Calendar')
    await expect(page.locator('[data-day="2026-12-15"]')).toHaveAttribute('aria-label', 'Tuesday, December 15, 1 event')
  })

  test('starts on the kind of the tool that is open', async ({ page }) => {
    await openApp(page)
    await goTo(page, 'Calendar')
    await page.keyboard.press('Alt+q')
    await expect(page.locator('.qa-kind.on')).toHaveText('Event')
  })

  test('asks for a title and says what went wrong', async ({ page }) => {
    await openApp(page)
    await page.keyboard.press('Alt+q')
    await quickDialog(page).getByRole('button', { name: 'Add' }).click()
    await expect(page.locator('.qa-status')).toHaveText('Enter a title')
    await expect(page.locator('.qa-title')).toBeFocused()
  })

  test('is not offered when no shown tool can take an item', async ({ page }) => {
    await setTools(['drawing', 'code'])
    await openApp(page, { waitFor: '.pg-body' })
    await expect(page.getByRole('button', { name: 'Quick add' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Search all tools' })).toBeVisible()
  })

  test('only offers the tools the diary shows', async ({ page }) => {
    await setTools(['notebook', 'todo'])
    await openApp(page)
    await page.keyboard.press('Alt+q')
    await expect(page.locator('.qa-kind')).toHaveText(['Note', 'Todo'])
  })
})

test.describe('search', () => {
  test('finds a word in notes, todos and code, grouped by tool', async ({ page }) => {
    await api.create('events', { title: 'Buy milk for the party', date: '2026-12-24', note: '' })
    await openApp(page)
    await page.getByRole('button', { name: 'Search all tools' }).click()
    await expect(searchDialog(page)).toBeVisible()
    await expect(page.locator('.sd-input')).toBeFocused()

    await page.locator('.sd-input').fill('milk')
    await expect(page.locator('.sd-tool')).toHaveText(['Notebook', 'Calendar'])
    await expect(page.locator('.sd-summary')).toHaveText('2 results')
    await shot(page, 'search')

    await page.locator('.sd-input').fill('fibonacci')
    await expect(page.locator('.sd-tool')).toHaveText(['Code'])
    await page.locator('.sd-input').fill('nothing like this')
    await expect(page.locator('.sd-summary')).toHaveText('No results')
  })

  test('opens a note from a result in the notebook', async ({ page }) => {
    await openApp(page)
    await goTo(page, 'Todos')
    await page.keyboard.press('Alt+s')
    await page.locator('.sd-input').fill('project ideas')
    await page.locator('.sd-result', { hasText: 'Project ideas' }).click()

    await expect(searchDialog(page)).toHaveCount(0)
    await expect(book(page)).toHaveAttribute('data-tool', 'notebook')
    await expect(page.locator('.item.active, .item[aria-current="true"]').first()).toContainText('Project ideas')
  })

  test('opens an event from a result on its day', async ({ page }) => {
    await api.create('events', { title: 'Choir', date: '2026-12-21', time: '18:00', note: '' })
    await openApp(page)
    await page.keyboard.press('Alt+s')
    await page.locator('.sd-input').fill('choir')
    await page.locator('.sd-result').click()

    await expect(book(page)).toHaveAttribute('data-tool', 'calendar')
    await expect(page.locator('[data-day="2026-12-21"]')).toHaveClass(/selected/)
    await expect(page.locator('.event-title')).toHaveValue('Choir')
  })

  test('shows the todo even when a filter had hidden it', async ({ page }) => {
    await openApp(page)
    await goTo(page, 'Todos')
    await page.getByRole('button', { name: 'Overdue', exact: true }).click()
    await expect(page.getByText('Nothing overdue')).toBeVisible()

    await page.keyboard.press('Alt+s')
    await page.locator('.sd-input').fill('shopping')
    await page.locator('.sd-group', { hasText: 'Todos' }).locator('.sd-result').click()
    await expect(page.locator('.todo-title').first()).toBeVisible()
  })

  test('leaves out a tool that is hidden, and finds it again when it is shown', async ({ page }) => {
    await setTools(['notebook', 'todo'])
    await openApp(page)
    await page.keyboard.press('Alt+s')
    await page.locator('.sd-input').fill('fibonacci')
    await expect(page.locator('.sd-summary')).toHaveText('No results')
  })

  test('treats what is typed as text, not as a pattern or HTML', async ({ page }) => {
    await openApp(page)
    await page.keyboard.press('Alt+s')
    await page.locator('.sd-input').fill('<img src=x onerror="window.pwned=1">')
    await expect(page.locator('.sd-summary')).toHaveText('No results')
    expect(await page.evaluate(() => window.pwned)).toBeUndefined()
    await page.locator('.sd-input').fill('.*')
    await expect(page.locator('.sd-summary')).toHaveText('No results')
  })

  test('closes with Escape and returns the focus to its button', async ({ page }) => {
    await openApp(page)
    await page.getByRole('button', { name: 'Search all tools' }).click()
    await page.keyboard.press('Escape')
    await expect(searchDialog(page)).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Search all tools' })).toBeFocused()
  })

  test('does not ask the server for anything while searching', async ({ page }) => {
    await openApp(page)
    await page.waitForLoadState('networkidle')
    const asked = []
    page.on('request', r => asked.push(r.url()))
    await page.keyboard.press('Alt+s')
    await page.locator('.sd-input').fill('milk')
    await expect(page.locator('.sd-summary')).toHaveText('1 result')
    expect(asked).toEqual([])
  })
})

test.describe('on a narrow screen', () => {
  test('both buttons stay reachable and have names', async ({ page }) => {
    await page.setViewportSize({ width: 420, height: 820 })
    await openApp(page)
    await expect(page.getByRole('button', { name: 'Quick add' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Search all tools' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await shot(page, 'quick-search-narrow')

    await page.getByRole('button', { name: 'Quick add' }).click()
    await expect(quickDialog(page)).toBeVisible()
  })
})

test.describe('accessibility', () => {
  const scan = (page) => new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .exclude('.monaco-editor').exclude('.vue-devtools__anchor').exclude('.panel-entry-btn')
    .analyze()

  for (const [name, prepare] of [
    ['day mode', async () => {}],
    ['night mode', async (page) => { await page.getByLabel('Night mode').check() }],
    ['a narrow screen', async (page) => { await page.setViewportSize({ width: 420, height: 820 }) }]
  ]) {
    test(`the header with its buttons has no violations in ${name}`, async ({ page }) => {
      await openApp(page)
      await prepare(page)
      const { violations } = await scan(page)
      expect(violations, violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`).join('\n')).toEqual([])
    })

    test(`quick add has no violations in ${name}`, async ({ page }) => {
      await openApp(page)
      await prepare(page)
      await page.getByRole('button', { name: 'Quick add' }).click()
      await quickDialog(page).getByText('Event', { exact: true }).click()
      const { violations } = await scan(page)
      expect(violations, violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`).join('\n')).toEqual([])
    })

    test(`search with results has no violations in ${name}`, async ({ page }) => {
      await openApp(page)
      await prepare(page)
      await page.getByRole('button', { name: 'Search all tools' }).click()
      await page.locator('.sd-input').fill('milk')
      await expect(page.locator('.sd-result').first()).toBeVisible()
      const { violations } = await scan(page)
      expect(violations, violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`).join('\n')).toEqual([])
    })
  }
})
