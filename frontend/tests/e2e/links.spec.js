import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { api, goTo, openApp, resetData, setTools, shot } from './helpers'

test.use({ timezoneId: 'Europe/Vienna', locale: 'en-US' })

const WITH_LINKS = ['notebook', 'drawing', 'todo', 'code', 'calendar', 'links']

test.beforeEach(async () => {
  await resetData()
  await setTools(WITH_LINKS)
})

async function openLinks(page) {
  await openApp(page)
  await goTo(page, 'Links')
  await expect(page.locator('.link-url')).toBeVisible()
}

const rows = (page) => page.locator('.row')
async function saveLink(page, { url, title, collection, note }) {
  await page.locator('.link-url').fill(url)
  if (title) await page.locator('.link-title').fill(title)
  if (collection !== undefined) await page.locator('.link-collection').fill(collection)
  if (note) await page.locator('.link-note').fill(note)
  await page.getByRole('button', { name: 'Save link' }).click()
}

test.describe('links', () => {
  test('stays hidden until it is chosen, and opens with Alt+6', async ({ page }) => {
    await setTools(['notebook', 'todo'])
    await openApp(page)
    await expect(page.locator('.tab[aria-label="Links"]')).toHaveCount(0)

    await setTools(WITH_LINKS)
    await page.reload()
    await page.keyboard.press('Alt+6')
    await expect(page.locator('.book')).toHaveAttribute('data-tool', 'links')
    await expect(page.locator('.tab[aria-label="Links"]')).toHaveAttribute('aria-keyshortcuts', 'Alt+6')
  })

  test('shows a book with six tools and the Tools tab, without scrolling', async ({ page }) => {
    await openApp(page)
    await expect(page.locator('.tab')).toHaveCount(7)
    await expect(page.locator('.tab-more')).toHaveCount(0)
    await shot(page, 'tabs-six-tools')
  })

  test('saves a link into a collection, and shows it as a link that opens in a new tab', async ({ page }) => {
    await openLinks(page)
    await saveLink(page, { url: 'https://example.org/docs', title: 'Docs', collection: 'Work', note: 'Read this' })

    await expect(rows(page)).toHaveCount(1)
    const a = rows(page).locator('a')
    await expect(a).toHaveText('Docs')
    await expect(a).toHaveAttribute('href', 'https://example.org/docs')
    await expect(a).toHaveAttribute('target', '_blank')
    await expect(a).toHaveAttribute('rel', 'noopener noreferrer')
    await expect(page.locator('.group-name')).toHaveText('Work 1')
    await expect(page.locator('.note')).toHaveText('Read this')
    await expect(page.locator('.link-url')).toBeFocused()
    await expect(page.locator('.link-collection')).toHaveValue('Work')
    await expect(page.locator('.pg-sub').nth(1)).toHaveText('1 link')
    await expect.poll(async () => (await api.list('links'))[0]).toMatchObject({ title: 'Docs', url: 'https://example.org/docs', collection: 'Work' })
    await shot(page, 'links')
  })

  test('opens the link in a new tab', async ({ page, context }) => {
    await api.create('links', { title: 'Local', url: 'http://localhost:5281/', note: '', collection: '' })
    await openLinks(page)
    const opened = context.waitForEvent('page')
    await rows(page).locator('a').click()
    const tab = await opened
    expect(tab.url()).toBe('http://localhost:5281/')
    // The new page has no handle on this one
    expect(await tab.evaluate(() => window.opener)).toBeNull()
  })

  test('uses the host as the title when there is none', async ({ page }) => {
    await openLinks(page)
    await saveLink(page, { url: 'https://www.example.org/a/b' })
    await expect(rows(page).locator('a')).toHaveText('www.example.org')
  })

  test('groups links by collection, sorted, and puts the ones without a collection last', async ({ page }) => {
    await api.create('links', { title: 'A', url: 'https://a.example/', note: '', collection: 'Zoo' })
    await api.create('links', { title: 'B', url: 'https://b.example/', note: '', collection: '' })
    await api.create('links', { title: 'C', url: 'https://c.example/', note: '', collection: 'Art' })
    await openLinks(page)
    await expect(page.locator('.group-name')).toHaveText(['Art 1', 'Zoo 1', 'No collection 1'])
  })

  test('suggests the collections that exist', async ({ page }) => {
    await api.create('links', { title: 'A', url: 'https://a.example/', note: '', collection: 'Zoo' })
    await openLinks(page)
    await expect(page.locator('#link-collections option')).toHaveCount(1)
  })

  test('deletes a link after a confirmation, and keeps it after Cancel', async ({ page }) => {
    await api.create('links', { title: 'Docs', url: 'https://example.org/', note: '', collection: '' })
    await openLinks(page)
    await rows(page).hover()
    await page.getByRole('button', { name: 'Delete Docs' }).click()
    await expect(page.locator('.modal-title')).toHaveText('Delete link?')
    await page.getByRole('button', { name: 'Cancel' }).click()
    await expect(rows(page)).toHaveCount(1)

    await rows(page).hover()
    await page.getByRole('button', { name: 'Delete Docs' }).click()
    await page.locator('.btn-confirm').click()
    await expect(rows(page)).toHaveCount(0)
    await expect.poll(async () => (await api.list('links')).length).toBe(0)
  })

  test('survives a reload', async ({ page }) => {
    await openLinks(page)
    await saveLink(page, { url: 'https://example.org/', title: 'Keep' })
    await expect.poll(async () => (await api.list('links')).length).toBe(1)
    await page.reload()
    await goTo(page, 'Links')
    await expect(rows(page).locator('a')).toHaveText('Keep')
  })
})

test.describe('the address is checked', () => {
  test('says what is fine and what is not while typing', async ({ page }) => {
    await openLinks(page)
    const check = page.locator('.check')
    await expect(check).toHaveText('')

    await page.locator('.link-url').fill('example.org')
    await expect(check).toContainText('full address')
    await page.locator('.link-url').fill('https://example.org/x')
    await expect(check).toHaveText('Address is fine: example.org')
  })

  for (const address of ['javascript:alert(1)', 'JAVASCRIPT:alert(1)', 'data:text/html,<script>alert(1)</script>', 'file:///etc/passwd', 'vbscript:x']) {
    test(`does not save ${address}`, async ({ page }) => {
      await openLinks(page)
      await saveLink(page, { url: address, title: 'Bad' })
      await expect(page.locator('.check')).toContainText('http')
      await expect(page.locator('.link-url')).toBeFocused()
      await expect(rows(page)).toHaveCount(0)
      expect(await api.list('links')).toHaveLength(0)
    })
  }

  test('asks for an address when the form is sent empty', async ({ page }) => {
    await openLinks(page)
    await page.getByRole('button', { name: 'Save link' }).click()
    await expect(page.locator('.check')).toHaveText('Enter an address')
  })

  test('the server refuses a javascript address as well', async () => {
    const res = await fetch('http://localhost:3181/links', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'x', url: 'javascript:alert(1)' })
    })
    expect(res.status).toBe(400)
  })

  test('shows a bad address that is already in the database as plain text, never as a link', async ({ page }) => {
    // Written behind the back of the checks, as a damaged or edited database might hold it
    await page.route('**/links', async (route) => {
      if (route.request().method() !== 'GET') return route.continue()
      await route.fulfill({ json: [{ id: 'x', title: 'Evil', url: 'javascript:window.pwned=1', note: '', collection: '', created_at: '' }] })
    })
    await openLinks(page)
    await expect(rows(page)).toHaveCount(1)
    await expect(rows(page).locator('a')).toHaveCount(0)
    await expect(rows(page).locator('.host')).toHaveText('Not a web address')
    await rows(page).locator('.link-text').click({ force: true })
    expect(await page.evaluate(() => window.pwned)).toBeUndefined()
  })

  test('shows a note as text, not as HTML', async ({ page }) => {
    await api.create('links', { title: 'T', url: 'https://example.org/', note: '<img src=x onerror="window.pwned=1">', collection: '' })
    await openLinks(page)
    await expect(page.locator('.note')).toHaveText('<img src=x onerror="window.pwned=1">')
    expect(await page.evaluate(() => window.pwned)).toBeUndefined()
  })
})

test.describe('privacy', () => {
  test('never asks another host for a title or an icon', async ({ page }) => {
    await api.create('links', { title: 'Elsewhere', url: 'https://example.org/page', note: '', collection: '' })
    await api.create('links', { title: 'Elsewhere 2', url: 'https://example.com/page', note: '', collection: '' })
    const outside = []
    page.on('request', request => {
      if (!/^(data:|blob:|about:|http:\/\/localhost:(5281|3181)\/)/.test(request.url())) outside.push(request.url())
    })
    await openLinks(page)
    await rows(page).first().hover()
    await rows(page).first().locator('a').focus()
    await saveLink(page, { url: 'https://example.net/new', title: 'New' })
    await expect(rows(page)).toHaveCount(3)
    await page.waitForLoadState('networkidle')
    expect(outside, `requests to other hosts:\n${outside.join('\n')}`).toEqual([])
  })
})

test.describe('search and layout', () => {
  test('finds a link by its note and marks it in the list', async ({ page }) => {
    await api.create('links', { title: 'Docs', url: 'https://example.org/', note: 'about birds', collection: 'Nature' })
    await api.create('links', { title: 'Other', url: 'https://example.com/', note: '', collection: '' })
    await openApp(page)
    await page.keyboard.press('Alt+s')
    await page.locator('.sd-input').fill('birds')
    await expect(page.locator('.sd-tool')).toHaveText(['Links'])
    await page.locator('.sd-result').click()

    await expect(page.locator('.book')).toHaveAttribute('data-tool', 'links')
    await expect(page.locator('.row.found')).toContainText('Docs')
    await expect(page.locator('.row.found a')).toBeFocused()
  })

  test('fits a narrow screen with a page switch', async ({ page }) => {
    await page.setViewportSize({ width: 420, height: 820 })
    await api.create('links', { title: 'Docs', url: 'https://example.org/a/very/long/address/that/goes/on/and/on/and/on', note: 'A note', collection: 'Work' })
    await openLinks(page)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await shot(page, 'links-narrow')
    await page.locator('.page-switch').getByRole('button', { name: 'Collections' }).click()
    await expect(rows(page)).toHaveCount(1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })

  test('looks right in night mode', async ({ page }) => {
    await api.create('links', { title: 'Docs', url: 'https://example.org/', note: 'A note', collection: 'Work' })
    await openLinks(page)
    await page.getByLabel('Night mode').check()
    await shot(page, 'links-night')
  })
})

test.describe('accessibility', () => {
  for (const [name, prepare] of [
    ['day mode', async () => {}],
    ['night mode', async (page) => { await page.getByLabel('Night mode').check() }],
    ['a narrow screen', async (page) => { await page.setViewportSize({ width: 420, height: 820 }) }]
  ]) {
    test(`has no violations in ${name}`, async ({ page }) => {
      await api.create('links', { title: 'Docs', url: 'https://example.org/', note: 'A note', collection: 'Work' })
      await api.create('links', { title: 'Loose', url: 'https://example.com/', note: '', collection: '' })
      await openApp(page)
      await prepare(page)
      await goTo(page, 'Links')
      await page.locator('.link-url').fill('example.org')
      await expect(page.locator('.check')).toContainText('full address')

      const scan = async () => (await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .exclude('.vue-devtools__anchor').analyze()).violations
      let violations = await scan()
      expect(violations, violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`).join('\n')).toEqual([])

      if (name === 'a narrow screen') {
        await page.locator('.page-switch').getByRole('button', { name: 'Collections' }).click()
        violations = await scan()
        expect(violations, violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`).join('\n')).toEqual([])
      }
    })
  }
})
