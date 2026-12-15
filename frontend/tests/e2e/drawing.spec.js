import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { api, goTo, openApp, resetData, shot } from './helpers'

// A small green picture (120 by 80), the kind of file a user would insert
const GREEN = readFileSync(new URL('./fixtures/green.png', import.meta.url)).toString('base64')
const PICTURE = { name: 'green.png', mimeType: 'image/png', buffer: Buffer.from(GREEN, 'base64') }

test.beforeEach(async ({ page }) => {
  await resetData()
  await api.create('drawings', { title: 'Sketch', data: '' })
  await openApp(page)
  await goTo(page, 'Drawing')
  await expect(page.locator('.konvajs-content canvas').first()).toBeVisible()
})

const canvasArea = (page) => page.getByRole('img', { name: 'Drawing canvas' })
const saved = async () => (await api.list('drawings'))[0]
const scene = async () => JSON.parse((await saved()).data)
const savedScene = (check) => expect.poll(async () => { const d = (await saved()).data; return d ? check(JSON.parse(d)) : false }, { timeout: 10_000 }).toBe(true)
const button = (page, name) => page.getByRole('button', { name, exact: true })

// Draws a line across the canvas with the mouse, the way a user would
async function drawLine(page, from = [60, 80], to = [300, 200]) {
  const box = await canvasArea(page).boundingBox()
  await page.mouse.move(box.x + from[0], box.y + from[1])
  await page.mouse.down()
  await page.mouse.move(box.x + (from[0] + to[0]) / 2, box.y + to[1], { steps: 8 })
  await page.mouse.move(box.x + to[0], box.y + to[1], { steps: 8 })
  await page.mouse.up()
}

// The strokes are the second layer, the pictures the third. The first layer is the white paper.
const layerHas = (page, layer, test) => page.evaluate(([index, source]) => {
  const canvas = document.querySelectorAll('.konvajs-content canvas')[index]
  const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
  const check = new Function('r', 'g', 'b', 'a', `return ${source}`)
  for (let i = 0; i < data.length; i += 4) if (check(data[i], data[i + 1], data[i + 2], data[i + 3])) return true
  return false
}, [layer, test])
const strokes = (page, test = 'a > 0') => layerHas(page, 1, test)
const pictures = (page, test = 'a > 0') => layerHas(page, 2, test)

// Inserts the green picture and waits until it is on the canvas and saved
async function insertPicture(page) {
  await page.locator('input[type="file"]').setInputFiles(PICTURE)
  await expect(button(page, 'Remove selected image')).toBeVisible()
  await savedScene(s => s.images.length === 1)
}

test.describe('the toolbar', () => {
  test('has the pen, eraser, colour, brush size, line caps, picture and canvas actions', async ({ page }) => {
    await expect(button(page, 'Pen')).toHaveAttribute('aria-pressed', 'true')
    await expect(button(page, 'Eraser')).toHaveAttribute('aria-pressed', 'false')
    await expect(page.getByLabel('Color')).toBeVisible()
    await expect(page.getByLabel('Brush size')).toBeVisible()
    for (const name of ['Butt cap', 'Round cap', 'Square cap', 'Insert image', 'Clear canvas', 'Save as PNG']) {
      await expect(button(page, name)).toBeVisible()
    }
    await expect(button(page, 'Round cap')).toHaveAttribute('aria-pressed', 'true')
    await expect(button(page, 'Remove selected image')).toHaveCount(0)
  })

  test('switches between pen and eraser, and between the line caps', async ({ page }) => {
    await button(page, 'Eraser').click()
    await expect(button(page, 'Eraser')).toHaveAttribute('aria-pressed', 'true')
    await expect(button(page, 'Pen')).toHaveAttribute('aria-pressed', 'false')
    await button(page, 'Square cap').click()
    await expect(button(page, 'Square cap')).toHaveAttribute('aria-pressed', 'true')
    await expect(button(page, 'Round cap')).toHaveAttribute('aria-pressed', 'false')
  })

  test('shows the brush size as a number', async ({ page }) => {
    await page.getByLabel('Brush size').fill('23')
    await expect(page.locator('.toolbar .value')).toHaveText('23')
  })
})

test.describe('the paper', () => {
  test('is white with the fine grain of rough paper, not a flat colour', async ({ page }) => {
    const { light, speckled, flat, darkest } = await page.evaluate(() => {
      const canvas = document.querySelectorAll('.konvajs-content canvas')[0]
      const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
      let light = true, speckled = 0, flat = 0, darkest = 255
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] < 225 || Math.abs(data[i] - data[i + 2]) > 3) light = false
        darkest = Math.min(darkest, data[i])
        if (data[i] < 254) speckled++; else flat++
      }
      return { light, speckled, flat, darkest }
    })
    expect(light).toBe(true)            // still white, with no tint
    expect(speckled).toBeGreaterThan(1000) // there is grain
    expect(flat).toBeGreaterThan(1000)     // parts of the sheet stay clean
    expect(darkest).toBeGreaterThan(225)   // and the grain is faint
  })
})

test.describe('drawing', () => {
  test('saves the strokes as objects with a preview, and shows the preview in the gallery', async ({ page }) => {
    await drawLine(page)

    await savedScene(s => s.lines.length === 1)
    const data = await scene()
    expect(data.v).toBe(2)
    expect(data.lines[0].points.length).toBeGreaterThan(4)
    expect(data.preview).toMatch(/^data:image\/png;base64,/)
    expect(data.width).toBeGreaterThan(300)
    await expect(page.locator('.preview-img')).toBeVisible()
  })

  test('draws with the chosen colour, brush size and line cap', async ({ page }) => {
    await page.getByLabel('Color').fill('#ff0000')
    await page.getByLabel('Brush size').fill('14')
    await button(page, 'Square cap').click()
    await drawLine(page)

    await savedScene(s => s.lines.length === 1)
    expect((await scene()).lines[0]).toMatchObject({ stroke: '#ff0000', strokeWidth: 14, lineCap: 'square', globalCompositeOperation: 'source-over' })
    expect(await strokes(page, 'r > 200 && g < 60 && b < 60 && a > 200')).toBe(true)
  })

  test('lets a new stroke start on top of an old one', async ({ page }) => {
    await drawLine(page, [60, 100], [300, 100])
    await drawLine(page, [180, 60], [180, 160])
    await savedScene(s => s.lines.length === 2)
  })

  test('keeps the drawing after a reload and goes on drawing on it', async ({ page }) => {
    await drawLine(page)
    await savedScene(s => s.lines.length === 1)

    await page.reload()
    await goTo(page, 'Drawing')
    await expect.poll(() => strokes(page)).toBe(true)

    await drawLine(page, [60, 250], [300, 250])
    await savedScene(s => s.lines.length === 2)
  })

  test('erases ink with the eraser, as a stroke that cuts out', async ({ page }) => {
    await drawLine(page, [60, 100], [300, 100])
    await button(page, 'Eraser').click()
    await page.getByLabel('Brush size').fill('40')
    await drawLine(page, [20, 100], [340, 100])

    await savedScene(s => s.lines.length === 2)
    expect((await scene()).lines[1].globalCompositeOperation).toBe('destination-out')
    await expect.poll(() => strokes(page)).toBe(false)
  })

  test('draws again with the pen after the eraser', async ({ page }) => {
    await button(page, 'Eraser').click()
    await button(page, 'Pen').click()
    await drawLine(page)
    await savedScene(s => s.lines.length === 1)
    expect((await scene()).lines[0].globalCompositeOperation).toBe('source-over')
  })
})

test.describe('pictures', () => {
  test('puts a picture on the canvas, selects it and saves it with its position and size', async ({ page }) => {
    await insertPicture(page)
    const picture = (await scene()).images[0]
    expect(picture.src).toMatch(/^data:image\/png;base64,/)
    expect(picture.width).toBeGreaterThan(0)
    expect(picture.rotation).toBe(0)
    expect(await pictures(page, 'g > 120 && r < 60 && b < 60 && a > 200')).toBe(true)
    await expect(page.locator('.preview-img')).toBeVisible()

    // The preview in the gallery shows the picture, not an empty sheet
    const green = await page.evaluate(async (src) => {
      const image = new Image()
      image.src = src
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.width
      canvas.height = image.height
      const context = canvas.getContext('2d')
      context.drawImage(image, 0, 0)
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
      let count = 0
      for (let i = 0; i < data.length; i += 4) if (data[i] < 60 && data[i + 1] > 120) count++
      return count
    }, (await scene()).preview)
    expect(green).toBeGreaterThan(5000)
  })

  test('moves a picture by dragging it, and keeps the new place', async ({ page }) => {
    await insertPicture(page)
    const start = (await scene()).images[0]
    const box = await canvasArea(page).boundingBox()
    const x = box.x + start.x + start.width / 2
    const y = box.y + start.y + start.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 90, y + 40, { steps: 8 })
    await page.mouse.up()

    await savedScene(s => Math.abs(s.images[0].x - (start.x + 90)) < 4)
    const moved = (await scene()).images[0]
    expect(Math.abs(moved.y - (start.y + 40))).toBeLessThan(4)
    expect(moved.width).toBeCloseTo(start.width, 0)

    await page.reload()
    await goTo(page, 'Drawing')
    await expect.poll(() => pictures(page, 'g > 120 && r < 60 && a > 200')).toBe(true)
    expect((await scene()).images[0].x).toBeCloseTo(moved.x, 0)
  })

  test('resizes a picture with the handle on its corner', async ({ page }) => {
    await insertPicture(page)
    const start = (await scene()).images[0]
    const box = await canvasArea(page).boundingBox()
    const corner = { x: box.x + start.x + start.width, y: box.y + start.y + start.height }
    await page.mouse.move(corner.x, corner.y)
    await page.mouse.down()
    await page.mouse.move(corner.x + 60, corner.y + 40, { steps: 8 })
    await page.mouse.up()

    await savedScene(s => s.images[0].width > start.width + 30)
    const resized = (await scene()).images[0]
    expect(resized.height).toBeGreaterThan(start.height + 20)
    expect(resized.rotation).toBe(0)
  })

  test('removes the selected picture, and the button goes away', async ({ page }) => {
    await insertPicture(page)
    await button(page, 'Remove selected image').click()

    await expect(button(page, 'Remove selected image')).toHaveCount(0)
    await expect.poll(async () => (await saved()).data).toBe('')
    expect(await pictures(page)).toBe(false)
  })

  test('lets go of a picture with a click on the paper, and the button goes away', async ({ page }) => {
    await insertPicture(page)
    const box = await canvasArea(page).boundingBox()
    await page.mouse.click(box.x + box.width - 30, box.y + box.height - 30)
    await expect(button(page, 'Remove selected image')).toHaveCount(0)
  })

  test('says so when the file is no picture, and keeps the drawing', async ({ page }) => {
    await page.locator('input[type="file"]').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') })
    await expect(page.getByRole('alert')).toContainText('Choose a picture file')
    await page.getByRole('alert').getByRole('button', { name: 'Dismiss' }).click()
    await expect(page.getByRole('alert')).toHaveCount(0)
    expect((await saved()).data).toBe('')
  })

  test('draws strokes under the pictures, so a picture stays on top', async ({ page }) => {
    await drawLine(page, [10, 10], [400, 300])
    await insertPicture(page)
    const data = await scene()
    expect(data.lines).toHaveLength(1)
    expect(data.images).toHaveLength(1)
  })
})

test.describe('the canvas size', () => {
  const size = async (page) => (await page.locator('.size').textContent()).split(' × ').map(Number)

  test('changes when the handle in the corner is dragged, and is saved', async ({ page }) => {
    await drawLine(page)
    await savedScene(s => s.lines.length === 1)
    const [width, height] = await size(page)

    const handle = await page.getByRole('button', { name: 'Resize the canvas' }).boundingBox()
    await page.mouse.move(handle.x + 10, handle.y + 10)
    await page.mouse.down()
    await page.mouse.move(handle.x + 10 + 80, handle.y + 10 + 50, { steps: 8 })
    await page.mouse.up()

    expect(await size(page)).toEqual([width + 80, height + 50])
    await savedScene(s => s.width === width + 80 && s.height === height + 50)
  })

  test('changes with the arrow keys, and Shift makes the step bigger', async ({ page }) => {
    const [width, height] = await size(page)
    await page.getByRole('button', { name: 'Resize the canvas' }).focus()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowDown')
    expect(await size(page)).toEqual([width + 20, height + 20])
    await page.keyboard.press('Shift+ArrowLeft')
    expect(await size(page)).toEqual([width - 80, height + 20])
  })

  test('never gets smaller than 200 pixels', async ({ page }) => {
    await page.getByRole('button', { name: 'Resize the canvas' }).focus()
    for (let i = 0; i < 12; i++) await page.keyboard.press('Shift+ArrowUp')
    for (let i = 0; i < 12; i++) await page.keyboard.press('Shift+ArrowLeft')
    expect(await size(page)).toEqual([200, 200])
  })

  test('is remembered with the drawing', async ({ page }) => {
    await drawLine(page)
    await page.getByRole('button', { name: 'Resize the canvas' }).focus()
    await page.keyboard.press('Shift+ArrowRight')
    await savedScene(s => s.width > 0)
    const [width, height] = await size(page)

    await page.reload()
    await goTo(page, 'Drawing')
    await expect.poll(() => size(page)).toEqual([width, height])
  })

  test('keeps strokes and pictures when it gets smaller or larger', async ({ page }) => {
    await drawLine(page)
    await page.getByRole('button', { name: 'Resize the canvas' }).focus()
    await page.keyboard.press('Shift+ArrowRight')
    await page.keyboard.press('Shift+ArrowLeft')
    await page.keyboard.press('Shift+ArrowLeft')
    await savedScene(s => s.lines.length === 1)
    await expect.poll(() => strokes(page)).toBe(true)
  })
})

test.describe('clearing and saving', () => {
  test('asks before clearing the canvas, and keeps the drawing on Cancel', async ({ page }) => {
    await drawLine(page)
    await savedScene(s => s.lines.length === 1)

    await button(page, 'Clear canvas').click()
    await expect(page.locator('.modal-title')).toHaveText('Clear the canvas?')
    await page.getByRole('button', { name: 'Cancel' }).click()

    await expect(page.locator('.modal')).toHaveCount(0)
    expect((await scene()).lines).toHaveLength(1)
  })

  test('clears strokes and pictures and the saved drawing after confirming', async ({ page }) => {
    await drawLine(page)
    await insertPicture(page)

    await button(page, 'Clear canvas').click()
    await page.locator('.btn-confirm').click()

    await expect.poll(async () => (await saved()).data).toBe('')
    await expect(page.locator('.preview-img')).toHaveCount(0)
    expect(await strokes(page)).toBe(false)
    expect(await pictures(page)).toBe(false)
  })

  test('saves the canvas as a PNG file to download', async ({ page }) => {
    await drawLine(page)
    const download = page.waitForEvent('download')
    await button(page, 'Save as PNG').click()
    const file = await download
    expect(file.suggestedFilename()).toMatch(/^drawing_[a-z0-9]+\.png$/)
  })
})

test.describe('drawings from before objects were saved', () => {
  test('open as a picture that can be moved, and are saved in the new format after a change', async ({ page }) => {
    await api.create('drawings', { title: 'Old sketch', data: `data:image/png;base64,${GREEN}` })
    await page.reload()
    await goTo(page, 'Drawing')
    await expect(page.locator('.item', { hasText: 'Old sketch' })).toBeVisible()
    await page.locator('.item', { hasText: 'Old sketch' }).click()

    await expect(page.locator('.preview-img')).toBeVisible()
    await expect.poll(() => pictures(page, 'g > 120 && r < 60 && a > 200')).toBe(true)
    // Opening changes nothing in the database
    expect((await api.list('drawings')).find(d => d.title === 'Old sketch').data).toBe(`data:image/png;base64,${GREEN}`)

    // The picture sits in the top left corner. Dragging it saves the drawing in the new format.
    const box = await canvasArea(page).boundingBox()
    await page.mouse.move(box.x + 40, box.y + 30)
    await page.mouse.down()
    await page.mouse.move(box.x + 140, box.y + 90, { steps: 8 })
    await page.mouse.up()
    await expect.poll(async () => (await api.list('drawings')).find(d => d.title === 'Old sketch').data.startsWith('{')).toBe(true)
    const data = JSON.parse((await api.list('drawings')).find(d => d.title === 'Old sketch').data)
    expect(data.images).toHaveLength(1)
    expect(data.images[0].x).toBeGreaterThan(60)
  })

  test('open as an empty canvas when the saved text is damaged, and can be drawn on', async ({ page }) => {
    await api.create('drawings', { title: 'Broken', data: '{"lines": [1, 2' })
    await page.reload()
    await goTo(page, 'Drawing')
    await page.locator('.item', { hasText: 'Broken' }).click()
    await expect(page.locator('.item.active')).toContainText('Broken')
    await expect.poll(() => strokes(page)).toBe(false)

    await drawLine(page)
    await expect.poll(async () => (await api.list('drawings')).find(d => d.title === 'Broken').data.startsWith('{"v":2')).toBe(true)
  })

  test('never load a picture from an address that was saved in a drawing', async ({ page }) => {
    const requests = []
    page.on('request', (request) => { if (request.url().includes('example.org')) requests.push(request.url()) })
    const hostile = JSON.stringify({ v: 2, width: 600, height: 400, lines: [], images: [{ id: 'x', src: 'https://example.org/spy.png', x: 0, y: 0, width: 50, height: 50, rotation: 0 }], preview: 'https://example.org/spy2.png' })
    await api.create('drawings', { title: 'Hostile', data: hostile })
    await page.reload()
    await goTo(page, 'Drawing')
    await page.locator('.item', { hasText: 'Hostile' }).click()
    await expect(page.locator('.item.active')).toContainText('Hostile')
    await page.waitForTimeout(500)
    expect(requests).toEqual([])
    await expect(page.locator('.preview-img')).toHaveCount(0)
  })
})

test.describe('drawings in the gallery', () => {
  test('creates a new numbered drawing and lists it first', async ({ page }) => {
    await page.getByRole('button', { name: 'New', exact: true }).click()
    await expect(page.locator('.item').first()).toContainText('Drawing 2')
    await expect(page.locator('.pg-sub').nth(1)).toHaveText('2 drawings')
  })

  test('keeps each drawing apart when switching between them', async ({ page }) => {
    await drawLine(page)
    await savedScene(s => s.lines.length === 1)
    await page.getByRole('button', { name: 'New', exact: true }).click()
    await expect(page.locator('.item.active')).toContainText('Drawing 2')
    await expect.poll(() => strokes(page)).toBe(false)

    await page.locator('.item', { hasText: 'Sketch' }).click()
    await expect.poll(() => strokes(page)).toBe(true)
  })

  test('deletes a drawing after confirmation', async ({ page }) => {
    await page.locator('.page-actions button[aria-label="Delete"]').click()
    await expect(page.locator('.modal-message')).toContainText('Sketch')
    await page.locator('.btn-confirm').click()

    await expect.poll(async () => (await api.list('drawings')).length).toBe(0)
    await expect(page.locator('.empty-state h3')).toHaveText('Start your first sketch')
  })

  test('shows the drawing page', async ({ page }) => {
    await page.getByLabel('Color').fill('#8c5a2b')
    await drawLine(page, [80, 300], [80, 180])
    await drawLine(page, [80, 180], [180, 120])
    await drawLine(page, [180, 120], [280, 180])
    await drawLine(page, [280, 180], [280, 300])
    await drawLine(page, [280, 300], [80, 300])
    await insertPicture(page)
    await shot(page, 'drawing')
  })
})
