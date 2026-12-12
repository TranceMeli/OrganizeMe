import { expect, test } from '@playwright/test'
import { api, goTo, openApp, resetData, setTools } from './helpers'

// Text that a user (or a damaged database) could hold must show as text and never run. Every title
// and note below tries to load an image and, if it did, to set window.pwned.
test.use({ timezoneId: 'Europe/Vienna', locale: 'en-US' })

const EVIL = '<img src=x onerror="window.pwned=(window.pwned||0)+1">'
const NOTHING_RUNS = async (page) => {
  expect(await page.evaluate(() => window.pwned)).toBeUndefined()
  await expect(page.locator('img[src="x"]')).toHaveCount(0)
}

test.beforeEach(async ({ page }) => {
  await resetData()
  await page.clock.setFixedTime(new Date('2026-12-11T12:00:00Z'))
  // The diary opens on Todos, so the tests below see each tool only when they open it.
  await page.addInitScript(() => localStorage.setItem('organizeme-ui', JSON.stringify({ tool: 'todo' })))
  await setTools(['todo', 'calendar', 'links', 'notebook'], { order: ['todo', 'calendar', 'links', 'notebook', 'drawing', 'code'] })
  await api.create('todos', { title: `Todo ${EVIL}`, due: '2026-12-11' })
  await api.create('events', { title: `Event ${EVIL}`, date: '2026-12-11', note: `Note ${EVIL}` })
  await api.create('links', { title: `Link ${EVIL}`, url: 'https://example.org/', note: `About ${EVIL}`, collection: `Group ${EVIL}` })
  await api.create('entries', { title: `Entry ${EVIL}`, content: `<p>Text ${EVIL}</p>`, mode: 'richtext' })
})

test.describe('the text of a note', () => {
  const HOSTILE = '<p><strong>Bold</strong> <img src="x" onerror="window.pwned=(window.pwned||0)+1"></p><script>window.pwned=(window.pwned||0)+1</script><a href="javascript:window.pwned=1">bad link</a>'

  for (const [mode, content] of [['richtext', HOSTILE], ['markdown', `**Bold**\n\n${HOSTILE}`]]) {
    test(`keeps its formatting and runs nothing in ${mode} mode`, async ({ page }) => {
      await resetData()
      await api.create('entries', { title: `Note ${mode}`, content, mode })
      await openApp(page)
      await goTo(page, 'Notebook')
      const card = page.locator('.preview-wrapper .card')
      await expect(card.locator('strong').first()).toHaveText('Bold')
      expect(await card.evaluate(el => el.innerHTML)).not.toMatch(/onerror|<script|javascript:/i)
      await page.locator('.card a', { hasText: 'bad link' }).click({ trial: true }).catch(() => {})
      expect(await page.evaluate(() => window.pwned)).toBeUndefined()
    })
  }
})

test.describe('markup in titles and notes', () => {
  test('is shown as text in the todo list and its preview', async ({ page }) => {
    await openApp(page)
    await goTo(page, 'Todos')
    await expect(page.locator('.todo-item .todo-title')).toHaveValue(`Todo ${EVIL}`)
    await expect(page.locator('.preview-item', { hasText: 'Todo' })).toContainText(EVIL)
    await NOTHING_RUNS(page)
  })

  test('is shown as text in the calendar: grid, day, agenda and upcoming list', async ({ page }) => {
    await openApp(page)
    await goTo(page, 'Calendar')
    await expect(page.locator('.event-title')).toHaveValue(`Event ${EVIL}`)
    await expect(page.locator('.event-note')).toHaveValue(`Note ${EVIL}`)
    for (const view of ['Week', 'Agenda', 'Month']) {
      await page.getByRole('group', { name: 'View' }).getByRole('button', { name: view }).click()
      await NOTHING_RUNS(page)
    }
  })

  test('is shown as text in the links, in the collection name and in the note', async ({ page }) => {
    await openApp(page)
    await goTo(page, 'Links')
    await expect(page.locator('.link-a')).toHaveText(`Link ${EVIL}`)
    await expect(page.locator('.note')).toHaveText(`About ${EVIL}`)
    await expect(page.locator('.group-name')).toContainText(`Group ${EVIL}`)
    await expect(page.locator('#link-collections option')).toHaveCount(1)
    await NOTHING_RUNS(page)
  })

  test('is shown as text in the confirmation dialog of a delete', async ({ page }) => {
    await openApp(page)
    await goTo(page, 'Todos')
    await page.locator('.todo-item').first().hover()
    await page.locator('.todo-item .del-btn').first().click()
    await expect(page.locator('.modal-message')).toContainText(EVIL)
    await NOTHING_RUNS(page)
    await page.getByRole('button', { name: 'Cancel' }).click()
  })
})

test.describe('search', () => {
  test('shows results from every tool as text', async ({ page }) => {
    await openApp(page)
    await page.keyboard.press('Alt+s')
    await page.locator('.sd-input').fill('onerror')
    await expect(page.locator('.sd-tool')).toHaveText(['Todos', 'Calendar', 'Links', 'Notebook'])
    await expect(page.locator('.sd-result')).toHaveCount(4)
    // Titles are shown as they are, the tags of a note's text are taken out
    await expect(page.locator('.sd-group', { hasText: 'Todos' }).locator('.sd-title')).toHaveText(`Todo ${EVIL}`)
    await expect(page.locator('.sd-group', { hasText: 'Links' }).locator('.sd-title')).toHaveText(`Link ${EVIL}`)
    await NOTHING_RUNS(page)
  })

  test('puts what was typed into the summary as text, not as HTML', async ({ page }) => {
    await openApp(page)
    await page.keyboard.press('Alt+s')
    await page.locator('.sd-input').fill(EVIL.replace('onerror', 'nomatch'))
    await expect(page.locator('.sd-summary')).toHaveText('No results')
    await NOTHING_RUNS(page)
  })

  test('opens a result of a todo and shows it as text', async ({ page }) => {
    await openApp(page)
    await page.keyboard.press('Alt+s')
    await page.locator('.sd-input').fill('onerror')
    await page.locator('.sd-group', { hasText: 'Todos' }).locator('.sd-result').click()
    await expect(page.locator('.book')).toHaveAttribute('data-tool', 'todo')
    await NOTHING_RUNS(page)
  })
})

test.describe('quick add', () => {
  test('saves markup in a title as text and answers with plain words', async ({ page }) => {
    await openApp(page)
    await page.keyboard.press('Alt+q')
    await page.locator('.qa-kind', { hasText: 'Event' }).click()
    await page.locator('.qa-title').fill(`Fresh ${EVIL}`)
    await page.getByRole('dialog', { name: 'Quick add' }).getByRole('button', { name: 'Add' }).click()
    await expect(page.locator('.qa-status')).toHaveText('Added to Calendar')
    await NOTHING_RUNS(page)
    await page.keyboard.press('Escape')

    await goTo(page, 'Calendar')
    await expect(page.locator('.event-title').filter({ hasText: '' }).first()).toBeVisible()
    expect((await api.list('events')).map(e => e.title)).toContain(`Fresh ${EVIL}`)
    await NOTHING_RUNS(page)
  })

  test('escapes the markup of a note, which becomes paragraphs', async ({ page }) => {
    await openApp(page)
    await page.keyboard.press('Alt+q')
    await page.locator('.qa-kind', { hasText: 'Note' }).click()
    await page.locator('.qa-title').fill('Plain title')
    await page.locator('.qa-text').fill(`Line ${EVIL}`)
    await page.getByRole('dialog', { name: 'Quick add' }).getByRole('button', { name: 'Add' }).click()
    await expect(page.locator('.qa-status')).toHaveText('Added to Notebook')

    const note = (await api.list('entries')).find(e => e.title === 'Plain title')
    expect(note.content).toBe('<p>Line &lt;img src=x onerror="window.pwned=(window.pwned||0)+1"&gt;</p>')
    await NOTHING_RUNS(page)
  })
})
