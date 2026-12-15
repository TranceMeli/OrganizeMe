import { describe, expect, it } from 'vitest'
import { MAX_SIZE, MIN_SIZE, parseDrawing, previewOf, serializeDrawing } from '@/modules/drawing/drawingData'

const PNG = 'data:image/png;base64,AAAA'
const line = (extra = {}) => ({ id: 'l1', points: [1, 2, 3, 4], stroke: '#112233', strokeWidth: 5, lineCap: 'round', lineJoin: 'round', globalCompositeOperation: 'source-over', ...extra })
const image = (extra = {}) => ({ id: 'i1', src: PNG, x: 10, y: 20, width: 100, height: 50, rotation: 15, ...extra })
const scene = (extra = {}) => ({ width: 800, height: 500, lines: [line()], images: [image()], ...extra })

describe('serializeDrawing', () => {
  it('saves the strokes, the pictures, the size and the preview as JSON with a version', () => {
    const saved = JSON.parse(serializeDrawing(scene(), PNG))
    expect(saved.v).toBe(2)
    expect(saved.width).toBe(800)
    expect(saved.lines).toHaveLength(1)
    expect(saved.images[0]).toMatchObject({ x: 10, y: 20, width: 100, height: 50, rotation: 15 })
    expect(saved.preview).toBe(PNG)
  })

  it('saves nothing for a canvas without strokes and pictures, so the gallery shows "No drawing yet"', () => {
    expect(serializeDrawing(scene({ lines: [], images: [] }), PNG)).toBe('')
  })

  it('does not save the loaded picture element, only its data', () => {
    const element = { image: new EventTarget() }
    const text = serializeDrawing(scene({ images: [{ ...image(), ...element }] }))
    expect(JSON.parse(text).images[0]).not.toHaveProperty('image')
  })

  it('rounds the size to whole pixels', () => {
    expect(JSON.parse(serializeDrawing(scene({ width: 640.6, height: 400.2 }))).width).toBe(641)
  })
})

describe('parseDrawing', () => {
  it('reads back what was saved', () => {
    const parsed = parseDrawing(serializeDrawing(scene(), PNG))
    expect(parsed.width).toBe(800)
    expect(parsed.lines[0].points).toEqual([1, 2, 3, 4])
    expect(parsed.images[0].src).toBe(PNG)
    expect(parsed.preview).toBe(PNG)
  })

  it.each([[''], [null], [undefined], [42], ['{not json'], ['[]'], ['null'], ['"text"']])('gives an empty drawing for %j', (data) => {
    expect(parseDrawing(data)).toEqual({ width: null, height: null, lines: [], images: [], preview: '' })
  })

  it('opens a drawing from before this format: the PNG becomes a picture, its own size', () => {
    const parsed = parseDrawing(PNG)
    expect(parsed.images).toHaveLength(1)
    expect(parsed.images[0]).toMatchObject({ src: PNG, x: 0, y: 0, width: null, height: null })
    expect(parsed.preview).toBe(PNG)
  })

  it('drops strokes that make no sense and repairs the rest', () => {
    const text = JSON.stringify({
      lines: [line(), line({ points: [1] }), line({ points: ['a', 'b'] }), null, 'x',
        line({ points: [1, 2, 3], stroke: 'red; background: url(x)', strokeWidth: 9999, lineCap: 'weird', globalCompositeOperation: 'xor' })],
      images: []
    })
    const parsed = parseDrawing(text)
    expect(parsed.lines).toHaveLength(2)
    expect(parsed.lines[1].points).toEqual([1, 2])
    expect(parsed.lines[1].stroke).toBe('#000000')
    expect(parsed.lines[1].strokeWidth).toBe(200)
    expect(parsed.lines[1].lineCap).toBe('round')
    expect(parsed.lines[1].globalCompositeOperation).toBe('source-over')
  })

  it('loads only pictures that are embedded as data, never an address', () => {
    const text = JSON.stringify({
      images: [image(), image({ src: 'https://example.org/x.png' }), image({ src: 'javascript:alert(1)' }),
        image({ src: 'data:text/html;base64,AAAA' }), image({ src: 'data:image/svg+xml;base64,AAAA' }), image({ src: 5 })],
      preview: 'https://example.org/p.png'
    })
    const parsed = parseDrawing(text)
    expect(parsed.images).toHaveLength(1)
    expect(parsed.preview).toBe('')
  })

  it('keeps the canvas size between 200 and 4000', () => {
    expect(parseDrawing(JSON.stringify({ width: 5, height: 99999 }))).toMatchObject({ width: MIN_SIZE, height: MAX_SIZE })
    expect(parseDrawing(JSON.stringify({ width: 'wide' })).width).toBeNull()
  })

  it('repairs a picture with a missing or odd position and size', () => {
    const parsed = parseDrawing(JSON.stringify({ images: [{ src: PNG, x: 'a', width: -4, height: 0, rotation: null }] }))
    expect(parsed.images[0]).toMatchObject({ x: 0, y: 0, width: null, height: null, rotation: 0 })
  })
})

describe('previewOf', () => {
  it('is the saved preview, the PNG of an older drawing, or nothing', () => {
    expect(previewOf(serializeDrawing(scene(), PNG))).toBe(PNG)
    expect(previewOf(PNG)).toBe(PNG)
    expect(previewOf('')).toBe('')
    expect(previewOf('{broken')).toBe('')
  })
})
