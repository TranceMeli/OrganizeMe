import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useDrawingState } from '@/modules/drawing/composables/useDrawingState'
import { serializeDrawing } from '@/modules/drawing/drawingData'

// jsdom does not load pictures. This Image reports a size and finishes loading, unless its address says "broken".
class FakeImage {
  constructor() { this.width = 400; this.height = 200 }
  set src(value) {
    this._src = value
    if (value.includes('BIG')) { this.width = 3200; this.height = 1600 }
    setTimeout(() => (value.includes('broken') ? this.onerror?.() : this.onload?.()), 0)
  }
  get src() { return this._src }
}

const PNG = 'data:image/png;base64,AAAA'
let state
beforeEach(() => {
  vi.stubGlobal('Image', FakeImage)
  state = useDrawingState()
  state.resetState()
})

const stroke = (points = [[1, 1], [5, 5]]) => {
  state.startLine({ x: points[0][0], y: points[0][1] })
  for (const [x, y] of points.slice(1)) state.extendLine({ x, y })
  state.endLine()
}
const file = (type = 'image/png', content = 'x') => new File([content], 'p', { type })
// What the file reader hands over, whatever the file holds
const readsAs = (value) => vi.spyOn(FileReader.prototype, 'readAsDataURL').mockImplementation(function () {
  Object.defineProperty(this, 'result', { value, configurable: true })
  this.onload()
})

describe('tools and strokes', () => {
  it('starts with the pen, a round cap and a brush of 5', () => {
    expect(state.tool.value).toBe('pen')
    expect(state.lineCap.value).toBe('round')
    expect(state.brushSize.value).toBe(5)
  })

  it('draws a stroke in the chosen colour, size and cap', () => {
    state.color.value = '#ff0000'
    state.brushSize.value = '12'
    state.setLineCap('square')
    stroke([[1, 2], [3, 4], [5, 6]])
    expect(state.lines).toHaveLength(1)
    expect(state.lines[0]).toMatchObject({ stroke: '#ff0000', strokeWidth: 12, lineCap: 'square', globalCompositeOperation: 'source-over' })
    expect(state.lines[0].points).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('erases by cutting out ink', () => {
    state.setTool('eraser')
    stroke()
    expect(state.lines[0].globalCompositeOperation).toBe('destination-out')
  })

  it('ignores a cap that does not exist', () => {
    state.setLineCap('pointy')
    expect(state.lineCap.value).toBe('round')
  })

  it('skips a point that is where the pen already is', () => {
    stroke([[1, 1], [1, 1], [2, 2], [2, 2]])
    expect(state.lines[0].points).toEqual([1, 1, 2, 2])
  })

  it('counts a finished stroke as a change, but not a move without a stroke', () => {
    state.extendLine({ x: 5, y: 5 })
    state.endLine()
    expect(state.revision.value).toBe(0)
    stroke()
    expect(state.revision.value).toBe(1)
  })

  it('does not draw before a stroke has started', () => {
    state.extendLine({ x: 1, y: 1 })
    expect(state.lines).toHaveLength(0)
  })

  it('switching the tool lets go of a selected picture', async () => {
    await state.addImageFromFile(file())
    expect(state.selectedImageId.value).not.toBeNull()
    state.setTool('eraser')
    expect(state.selectedImageId.value).toBeNull()
  })
})

describe('pictures', () => {
  it('puts a picture in the middle, at most half the canvas, and selects it', async () => {
    const id = await state.addImageFromFile(file())
    expect(state.images).toHaveLength(1)
    expect(state.selectedImageId.value).toBe(id)
    const picture = state.images[0]
    expect(picture.width).toBeLessThanOrEqual(400)
    expect(picture.height).toBeLessThanOrEqual(250)
    expect(picture.x + picture.width / 2).toBeCloseTo(400)
    expect(picture.src).toMatch(/^data:image\/png;base64,/)
    expect(state.revision.value).toBe(1)
  })

  it('refuses a file that is no picture', async () => {
    await expect(state.addImageFromFile(file('text/plain'))).rejects.toThrow('Choose a picture file')
    await expect(state.addImageFromFile(null)).rejects.toThrow()
    expect(state.images).toHaveLength(0)
  })

  it('refuses a picture that cannot be read', async () => {
    const reader = readsAs('data:image/png;base64,broken')
    await expect(state.addImageFromFile(file())).rejects.toThrow('could not be read')
    expect(state.images).toHaveLength(0)
    reader.mockRestore()
  })

  it('moves, turns and resizes a picture, but never below 30 pixels', async () => {
    const id = await state.addImageFromFile(file())
    state.updateImageTransform(id, { x: 5, y: 6, width: 10, height: 500, rotation: 45 })
    expect(state.images[0]).toMatchObject({ x: 5, y: 6, width: 30, height: 500, rotation: 45 })
    expect(state.revision.value).toBe(2)
  })

  it('ignores a change to a picture that is gone', () => {
    state.updateImageTransform('nope', { x: 1, y: 1, width: 100, height: 100, rotation: 0 })
    expect(state.revision.value).toBe(0)
  })

  it('removes the selected picture, and only that one', async () => {
    await state.addImageFromFile(file())
    const second = await state.addImageFromFile(file())
    state.removeSelectedImage()
    expect(state.images.map(i => i.id)).not.toContain(second)
    expect(state.images).toHaveLength(1)
    expect(state.selectedImageId.value).toBeNull()
  })

  it('removing with nothing selected changes nothing', async () => {
    await state.addImageFromFile(file())
    state.deselectImage()
    const before = state.revision.value
    state.removeSelectedImage()
    expect(state.images).toHaveLength(1)
    expect(state.revision.value).toBe(before)
  })
})

describe('the canvas', () => {
  it('has a size that stays between 200 and 4000 pixels', () => {
    state.resizeStage(50, 90000)
    expect(state.stageSize.width).toBe(200)
    expect(state.stageSize.height).toBe(4000)
  })

  it('resizing alone is not a change; letting go of the handle is', () => {
    state.resizeStage(900, 600)
    expect(state.revision.value).toBe(0)
    state.finishResize()
    expect(state.revision.value).toBe(1)
  })

  it('is emptied by clear, strokes and pictures, but keeps its size', async () => {
    stroke()
    await state.addImageFromFile(file())
    state.resizeStage(900, 600)
    state.resetCanvas()
    expect(state.lines).toHaveLength(0)
    expect(state.images).toHaveLength(0)
    expect(state.stageSize.width).toBe(900)
  })
})

describe('loadScene', () => {
  it('opens a saved drawing with its size, strokes and pictures, and counts nothing as a change', async () => {
    const data = serializeDrawing({
      width: 640, height: 360,
      lines: [{ id: 'l', points: [1, 2, 3, 4], stroke: '#112233', strokeWidth: 4, lineCap: 'butt', lineJoin: 'round', globalCompositeOperation: 'source-over' }],
      images: [{ id: 'i', src: PNG, x: 10, y: 20, width: 100, height: 50, rotation: 30 }]
    }, PNG)
    await state.loadScene(data)
    expect(state.stageSize).toMatchObject({ width: 640, height: 360 })
    expect(state.lines[0].lineCap).toBe('butt')
    expect(state.images[0]).toMatchObject({ x: 10, width: 100, rotation: 30 })
    expect(state.revision.value).toBe(0)
    expect(state.selectedImageId.value).toBeNull()
  })

  it('opens an older PNG drawing as a movable picture with its own size, on a canvas that fits it', async () => {
    await state.loadScene(PNG)
    expect(state.images).toHaveLength(1)
    expect(state.images[0]).toMatchObject({ x: 0, y: 0, width: 400, height: 200 })
    expect(state.stageSize.width).toBe(800)
  })

  it('opens an empty drawing with the canvas size it is given', async () => {
    await state.loadScene('', { width: 612, height: 333 })
    expect(state.stageSize).toMatchObject({ width: 612, height: 333 })
    expect(state.lines).toHaveLength(0)
  })

  it('leaves out a picture that cannot be loaded and keeps the rest', async () => {
    const data = JSON.stringify({ lines: [{ points: [1, 2, 3, 4] }], images: [{ src: 'data:image/png;base64,broken' }, { src: PNG }] })
    await state.loadScene(data)
    expect(state.lines).toHaveLength(1)
    expect(state.images).toHaveLength(1)
  })

  it('lets the last drawing win when two are opened one after the other', async () => {
    const first = JSON.stringify({ lines: [{ points: [1, 1, 2, 2], id: 'first' }], images: [{ src: PNG }] })
    const second = JSON.stringify({ lines: [{ points: [3, 3, 4, 4], id: 'second' }], images: [] })
    const opening = state.loadScene(first)
    await state.loadScene(second)
    await opening
    expect(state.lines.map(l => l.id)).toEqual(['second'])
    expect(state.images).toHaveLength(0)
  })

  it('gives strokes and pictures an id when the saved ones have none', async () => {
    await state.loadScene(JSON.stringify({ lines: [{ points: [1, 1, 2, 2] }], images: [{ src: PNG, width: 50, height: 50 }] }))
    expect(state.lines[0].id).toBeTruthy()
    expect(state.images[0].id).toBeTruthy()
  })
})

describe('large pictures', () => {
  it('are scaled down to 1600 pixels on the long side before they are stored', async () => {
    const context = { drawImage: vi.fn() }
    const canvas = { width: 0, height: 0, getContext: () => context, toDataURL: vi.fn(() => 'data:image/png;base64,SMALL') }
    vi.spyOn(document, 'createElement').mockImplementation((tag) => (tag === 'canvas' ? canvas : Document.prototype.createElement.call(document, tag)))
    const reader = readsAs('data:image/png;base64,BIG')
    await state.addImageFromFile(file())
    expect(canvas.width).toBe(1600)
    expect(canvas.height).toBe(800)
    expect(state.images[0].src).toBe('data:image/png;base64,SMALL')
    reader.mockRestore()
    document.createElement.mockRestore()
  })
})
