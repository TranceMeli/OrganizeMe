import { expect, test } from '@playwright/test'
import { api, docShot, resetData, savedIndicator } from './helpers'

// The tutorial in documentation.md, step by step. It is a test so that the steps keep working, and
// it takes the pictures that the tutorial shows (docs/screenshots/tutorial-*.png).
test.use({ timezoneId: 'Europe/Vienna', locale: 'en-US' })

test('the first day tutorial works as written, and its pictures are taken', async ({ page }) => {
  await resetData({ newDiary: true })
  await page.clock.setFixedTime(new Date('2026-12-11T12:00:00Z'))

  // 1. Choose your tools
  await page.goto('/')
  // The Vue devtools button of the dev server would show up in every picture
  await page.addStyleTag({ content: '.vue-devtools__anchor{display:none!important}' })
  await expect(page.getByRole('heading', { name: 'Welcome' })).toBeVisible()
  await page.getByRole('button', { name: /Planner/ }).click()
  await expect(page.getByRole('checkbox', { name: /Calendar/ })).toBeChecked()
  await docShot(page, 'tutorial-1-welcome')
  await page.getByRole('button', { name: 'Start writing' }).click()
  await expect(page.locator('.tab:not(.tab-tools)')).toHaveCount(3)
  await expect(page.locator('.tab:not(.tab-tools)')).toHaveText([/Notebook/, /Todos/, /Calendar/])

  // 2. Write a note
  await page.locator('.tab[aria-label="Notebook"]').click()
  await page.keyboard.press('Alt+n')
  await page.locator('.title-input').fill('Ideas for the garden')
  await page.locator('.editor .tiptap').click()
  await page.keyboard.type('Plant tomatoes in May. Ask the neighbours about the old fence.')
  await savedIndicator(page)
  await docShot(page, 'tutorial-2-note')

  // 3. A todo with a date
  await page.locator('.tab[aria-label="Todos"]').click()
  await page.locator('.new-input').fill('Order seeds')
  await page.locator('.new-due').fill('2026-12-24')
  await page.keyboard.press('Enter')
  await expect(page.locator('.todo-item')).toHaveCount(1)
  await expect(page.locator('.new-input')).toHaveValue('')
  await page.locator('.new-input').fill('Call the plumber')
  await page.locator('.new-due').fill('2026-12-10')
  await page.keyboard.press('Enter')
  await expect(page.locator('.todo-item')).toHaveCount(2)
  await expect(page.locator('.todo-item .due-chip')).toHaveText([/Overdue, Dec 10/, /Dec 24/])
  await docShot(page, 'tutorial-3-todos')
  await page.getByRole('button', { name: /^Overdue/ }).click()
  await expect(page.locator('.todo-item:not(.done)')).toHaveCount(1)
  await page.getByRole('button', { name: 'All', exact: true }).click()

  // 4. An event
  await page.locator('.tab[aria-label="Calendar"]').click()
  await page.locator('[data-day="2026-12-14"]').click()
  await page.locator('.cal-title').fill('Team meeting')
  await page.locator('.cal-time:not(.cal-end)').fill('09:00')
  await page.locator('.cal-end').fill('10:00')
  await page.locator('.add-btn').click()
  await expect(page.locator('.event-title')).toHaveValue('Team meeting')
  await expect(page.locator('.event-dur')).toContainText('1 h')
  await docShot(page, 'tutorial-4-calendar')
  await page.getByRole('button', { name: 'Week', exact: true }).click()
  await docShot(page, 'tutorial-4-calendar-week')
  await page.getByRole('button', { name: 'Month', exact: true }).click()

  // 5. Quick add without leaving the page
  await page.keyboard.press('Alt+q')
  await page.locator('.qa-kind', { hasText: 'Note' }).click()
  await page.locator('.qa-title').fill('Birthday present ideas')
  await page.locator('.qa-text').fill('A book, a plant, a voucher')
  await docShot(page, 'tutorial-5-quick-add')
  await page.getByRole('dialog', { name: 'Quick add' }).getByRole('button', { name: 'Add' }).click()
  await expect(page.locator('.qa-status')).toHaveText('Added to Notebook')
  await docShot(page, 'tutorial-5-quick-add-done')
  await page.keyboard.press('Escape')
  await expect(page.locator('.book')).toHaveAttribute('data-tool', 'calendar')

  // 6. Search
  await page.keyboard.press('Alt+s')
  await page.locator('.sd-input').fill('plant')
  await expect(page.locator('.sd-tool')).toHaveText(['Notebook'])
  await expect(page.locator('.sd-result')).toHaveCount(2)
  await docShot(page, 'tutorial-6-search')
  await page.locator('.sd-result').first().click()
  await expect(page.locator('.book')).toHaveAttribute('data-tool', 'notebook')

  // 7. Add a tool
  await page.getByRole('button', { name: 'Choose tools' }).click()
  const dialog = page.getByRole('dialog', { name: 'Your tools' })
  await dialog.getByRole('switch', { name: 'Show Links' }).click()
  await docShot(page, 'tutorial-7-tools')
  await dialog.getByRole('button', { name: 'Done' }).click()
  await expect(page.locator('.tab[aria-label="Links"]')).toBeVisible()
  await expect.poll(async () => (await api.get('settings')).tools.enabled).toContain('links')
})
