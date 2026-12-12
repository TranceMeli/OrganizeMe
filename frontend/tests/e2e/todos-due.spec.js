import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { api, goTo, openApp, resetData, setDate, shot } from './helpers'

// "Today" is fixed to 11 December 2026, so overdue and due-today are the same on every day of the year
test.use({ timezoneId: 'Europe/Vienna', locale: 'en-US' })

test.beforeEach(async ({ page }) => {
  await resetData()
  await page.clock.setFixedTime(new Date('2026-12-11T12:00:00Z'))
})

const make = (title, due) => api.create('todos', due ? { title, due } : { title })
const rows = (page) => page.locator('.todo-item:not(.done)')
const titles = (page) => rows(page).locator('.todo-title').evaluateAll(list => list.map(i => i.value))

async function openTodos(page) {
  await openApp(page)
  await goTo(page, 'Todos')
  await expect(page.locator('.new-input')).toBeVisible()
}

test.describe('todo due dates', () => {
  test('sorts by due day, marks overdue and today with words, and leaves undated todos last', async ({ page }) => {
    await make('Someday')
    await make('Later', '2026-12-20')
    await make('Late', '2026-12-01')
    await make('Now', '2026-12-11')
    await openTodos(page)

    expect(await titles(page)).toEqual(['Late', 'Now', 'Later', 'Someday'])
    await expect(rows(page).nth(0).locator('.due-chip')).toHaveText('Overdue, Dec 1')
    await expect(rows(page).nth(1).locator('.due-chip')).toHaveText('Today')
    await expect(rows(page).nth(2).locator('.due-chip')).toHaveText('Dec 20')
    await expect(rows(page).nth(3).locator('.due-chip')).toHaveCount(0)
    await expect(page.locator('.pg-sub').nth(1)).toHaveText('4 open, 1 overdue')
    await shot(page, 'todos-due')
  })

  test('adds a todo with a due date', async ({ page }) => {
    await openTodos(page)
    await page.locator('.new-input').fill('Pay rent')
    await page.locator('.new-due').fill('2026-12-31')
    await page.locator('.add-btn').click()

    await expect(rows(page).first().locator('.due-chip')).toHaveText('Dec 31')
    await expect(page.locator('.new-due')).toHaveValue('')
    await expect.poll(async () => (await api.list('todos'))[0]).toMatchObject({ title: 'Pay rent', due: '2026-12-31' })
  })

  test('changes and clears the date of a todo, and keeps it after a reload', async ({ page }) => {
    await make('Call mum', '2026-12-12')
    await openTodos(page)

    await setDate(rows(page).first().locator('.todo-due'), '2026-12-05')
    await expect(rows(page).first().locator('.due-chip')).toHaveText('Overdue, Dec 5')
    await expect.poll(async () => (await api.list('todos'))[0].due).toBe('2026-12-05')

    await page.reload()
    await goTo(page, 'Todos')
    await expect(rows(page).first().locator('.due-chip')).toHaveText('Overdue, Dec 5')

    await setDate(rows(page).first().locator('.todo-due'), '')
    await expect(rows(page).first().locator('.due-chip')).toHaveCount(0)
    await expect.poll(async () => (await api.list('todos'))[0].due).toBeNull()
  })

  test('filters to today and to overdue', async ({ page }) => {
    await make('Someday')
    await make('Late', '2026-12-01')
    await make('Now', '2026-12-11')
    await openTodos(page)

    await page.getByRole('button', { name: 'Overdue 1' }).click()
    expect(await titles(page)).toEqual(['Late'])
    await page.getByRole('button', { name: /^Today \d/ }).click()
    expect(await titles(page)).toEqual(['Now'])
    await expect(page.getByRole('button', { name: /^Today \d/ })).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: /^All \d/ }).click()
    expect(await titles(page)).toHaveLength(3)
  })

  test('shows how many todos each filter has, and explains the order', async ({ page }) => {
    await make('Someday')
    await make('Later', '2026-12-20')
    await make('Late', '2026-12-01')
    await make('Now', '2026-12-11')
    await openTodos(page)

    await expect(page.locator('.filter')).toHaveText(['All 4', 'Today 1', 'Overdue 1'])
    await expect(page.locator('.sort-hint')).toHaveText('Sorted by due date, todos without a date come last.')
  })

  test('shows no sort hint while no todo has a due date', async ({ page }) => {
    await make('Someday')
    await openTodos(page)
    await expect(page.locator('.filter')).toHaveText(['All 1', 'Today 0', 'Overdue 0'])
    await expect(page.locator('.sort-hint')).toHaveCount(0)
  })

  test('says so when a filter has nothing to show', async ({ page }) => {
    await make('Someday')
    await openTodos(page)
    await page.getByRole('button', { name: /^Overdue \d/ }).click()
    await expect(page.getByText('Nothing overdue')).toBeVisible()
  })

  test('a todo that is done is no longer overdue', async ({ page }) => {
    await make('Late', '2026-12-01')
    await openTodos(page)
    await rows(page).first().locator('.checkbox').click()
    await expect(rows(page)).toHaveCount(0)
    await expect(page.locator('.pg-sub').nth(1)).toHaveText('0 open')
  })

  test('shows the date chip on the right page too', async ({ page }) => {
    await make('Late', '2026-12-01')
    await openTodos(page)
    await expect(page.locator('.preview-item .due-chip')).toHaveText('Overdue, Dec 1')
  })

  test('keeps the date a user picks, whatever the time zone', async ({ page }) => {
    await make('Date', '2026-12-31')
    await openTodos(page)
    await expect(rows(page).first().locator('.todo-due')).toHaveValue('2026-12-31')
  })
})

test.describe('todo due dates, accessibility', () => {
  for (const [name, prepare] of [
    ['day mode', async () => {}],
    ['night mode', async (page) => { await page.getByLabel('Night mode').check() }],
    ['a narrow screen', async (page) => { await page.setViewportSize({ width: 420, height: 820 }) }]
  ]) {
    test(`has no violations in ${name}`, async ({ page }) => {
      await make('Someday')
      await make('Late', '2026-12-01')
      await make('Now', '2026-12-11')
      await make('Later', '2026-12-24')
      await openApp(page)
      await prepare(page)
      await goTo(page, 'Todos')
      await expect(page.locator('.due-chip').first()).toBeVisible()

      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .exclude('.vue-devtools__anchor')
        .analyze()
      expect(violations, violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`).join('\n')).toEqual([])
    })
  }
})
