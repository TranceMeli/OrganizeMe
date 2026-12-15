import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { api, goTo, openApp, resetData, setTools } from './helpers'

// The user can move the binding between the two pages and give the list of items more or less
// room. Both are remembered for each tool, and both can be used with the keyboard.
test.use({ timezoneId: 'Europe/Vienna', locale: 'en-US', viewport: { width: 1400, height: 800 } })

test.beforeEach(async ({ page }) => {
  await resetData()
  await setTools(['notebook', 'drawing', 'todo', 'code'])
  for (let i = 1; i <= 12; i++) await api.create('entries', { title: `Entry ${i}`, content: `<p>Text ${i}</p>`, mode: 'richtext' })
  await openApp(page)
  await expect(page.locator('.item-list .item')).toHaveCount(12)
})

const divider = (page) => page.getByRole('separator', { name: 'Resize the two pages' })
const grip = (page) => page.getByRole('separator', { name: 'Resize the list' })
const widths = async (page) => {
  const [left, right] = await Promise.all([page.locator('.spread > .pg').first().boundingBox(), page.locator('.spread > .pg.right').boundingBox()])
  return { left: left.width, right: right.width, share: left.width / (left.width + right.width) }
}
const listHeight = async (page) => (await page.locator('.list-wrap').boundingBox()).height

async function dragBy(page, locator, dx, dy) {
  const box = await locator.boundingBox()
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: 8 })
  await page.mouse.up()
}

test.describe('the two pages', () => {
  test('are half and half at the start, with a divider that says so', async ({ page }) => {
    expect((await widths(page)).share).toBeGreaterThan(0.49)
    expect((await widths(page)).share).toBeLessThan(0.51)
    await expect(divider(page)).toHaveAttribute('aria-valuenow', '50')
    await expect(divider(page)).toHaveAttribute('aria-valuemin', '30')
    await expect(divider(page)).toHaveAttribute('aria-valuemax', '70')
  })

  test('move when the divider is dragged, and the writing page grows', async ({ page }) => {
    const before = await widths(page)
    await dragBy(page, divider(page), 150, 0)
    const after = await widths(page)
    expect(after.left).toBeGreaterThan(before.left + 100)
    expect(after.right).toBeLessThan(before.right - 100)
    await expect(divider(page)).not.toHaveAttribute('aria-valuenow', '50')
  })

  test('stop at 30 and 70 percent', async ({ page }) => {
    await dragBy(page, divider(page), 650, 0) // to the edge of the window, Firefox sends no events beyond it
    await expect(divider(page)).toHaveAttribute('aria-valuenow', '70')
    await dragBy(page, divider(page), -800, 0)
    await expect(divider(page)).toHaveAttribute('aria-valuenow', '30')
    expect((await widths(page)).share).toBeLessThan(0.31)
  })

  test('move with the arrow keys, Home, End, and Enter resets', async ({ page }) => {
    await divider(page).focus()
    await page.keyboard.press('ArrowRight')
    await expect(divider(page)).toHaveAttribute('aria-valuenow', '52')
    await page.keyboard.press('Shift+ArrowLeft')
    await expect(divider(page)).toHaveAttribute('aria-valuenow', '42')
    await page.keyboard.press('End')
    await expect(divider(page)).toHaveAttribute('aria-valuenow', '70')
    await page.keyboard.press('Home')
    await expect(divider(page)).toHaveAttribute('aria-valuenow', '30')
    await page.keyboard.press('Enter')
    await expect(divider(page)).toHaveAttribute('aria-valuenow', '50')
    await expect(divider(page)).toBeFocused()
  })

  test('go back to half and half with a double click', async ({ page }) => {
    await dragBy(page, divider(page), 120, 0)
    await divider(page).dblclick()
    await expect(divider(page)).toHaveAttribute('aria-valuenow', '50')
  })

  test('are remembered after a reload, for each tool on its own', async ({ page }) => {
    await divider(page).focus()
    await page.keyboard.press('End')
    await goTo(page, 'Todos')
    await expect(divider(page)).toHaveAttribute('aria-valuenow', '50')
    await divider(page).focus()
    await page.keyboard.press('Home')

    await page.reload()
    await expect(page.locator('.spread')).toBeVisible()
    await goTo(page, 'Notebook')
    await expect(divider(page)).toHaveAttribute('aria-valuenow', '70')
    await goTo(page, 'Todos')
    await expect(divider(page)).toHaveAttribute('aria-valuenow', '30')
  })

  test('start at half and half when the saved value is damaged', async ({ page }) => {
    await page.evaluate(() => localStorage.setItem('organizeme-layout', '{"split":{"notebook":"wide"},"list":{"notebook":-4}}'))
    await page.reload()
    await expect(divider(page)).toHaveAttribute('aria-valuenow', '50')
  })

  test('have no divider on a narrow screen, where one page shows at a time', async ({ page }) => {
    await page.setViewportSize({ width: 600, height: 800 })
    await expect(divider(page)).toHaveCount(0)
  })
})

test.describe('the list of entries', () => {
  test('has a handle on its corner, and the list scrolls until it is given more room', async ({ page }) => {
    await expect(grip(page)).toBeVisible()
    const list = page.locator('.item-list')
    expect(await list.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true)
  })

  test('grows and shrinks when the handle is dragged', async ({ page }) => {
    const start = await listHeight(page)
    await dragBy(page, grip(page), 0, 150)
    const taller = await listHeight(page)
    expect(taller).toBeGreaterThan(start + 100)
    await dragBy(page, grip(page), 0, -120)
    expect(await listHeight(page)).toBeLessThan(taller - 80)
  })

  test('keeps at least one item and leaves room for the entry below it', async ({ page }) => {
    await dragBy(page, grip(page), 0, -2000)
    expect(await listHeight(page)).toBeGreaterThanOrEqual(70)
    await dragBy(page, grip(page), 0, 3000)
    const page_ = await page.locator('.preview-wrapper').boundingBox()
    expect(await listHeight(page)).toBeLessThanOrEqual(page_.height * 0.76)
    await expect(page.locator('.preview-wrapper .card')).toBeVisible()
  })

  test('changes with the arrow keys, and Enter gives it the automatic height back', async ({ page }) => {
    const start = await listHeight(page)
    await grip(page).focus()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowDown')
    expect(await listHeight(page)).toBeGreaterThan(start + 40)
    await page.keyboard.press('Enter')
    expect(Math.abs((await listHeight(page)) - start)).toBeLessThan(2)
    await expect(grip(page)).toBeFocused()
  })

  test('returns to the automatic height with a double click', async ({ page }) => {
    const start = await listHeight(page)
    await dragBy(page, grip(page), 0, 120)
    await grip(page).dblclick()
    expect(Math.abs((await listHeight(page)) - start)).toBeLessThan(2)
  })

  test('is remembered after a reload', async ({ page }) => {
    await dragBy(page, grip(page), 0, 130)
    const set = await listHeight(page)
    await page.reload()
    await expect(page.locator('.item-list .item')).toHaveCount(12)
    expect(Math.abs((await listHeight(page)) - set)).toBeLessThan(2)
  })

  test('still opens an entry by clicking it, after the list was resized', async ({ page }) => {
    await dragBy(page, grip(page), 0, 100)
    await page.locator('.item', { hasText: 'Entry 3' }).click()
    await expect(page.locator('.title-input')).toHaveValue('Entry 3')
  })

  test('is a separate size for each tool', async ({ page }) => {
    await api.create('snippets', { title: 'Snippet', code: 'let a = 1', language: 'javascript' })
    await page.reload()
    await expect(page.locator('.item-list .item')).toHaveCount(12)
    await dragBy(page, grip(page), 0, 130)
    await goTo(page, 'Code')
    await expect(page.locator('.list-wrap')).toBeVisible()
    await expect(page.locator('.list-wrap')).not.toHaveClass(/sized/)
    await goTo(page, 'Notebook')
    await expect(page.locator('.list-wrap')).toHaveClass(/sized/)
  })
})

test.describe('accessibility', () => {
  for (const night of [false, true]) {
    test(`has no violations with both handles in ${night ? 'night' : 'day'} mode`, async ({ page }) => {
      if (night) await page.getByLabel('Night mode').check()
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .exclude('.vue-devtools__anchor')
        .analyze()
      expect(violations, violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`).join('\n')).toEqual([])
    })
  }
})
