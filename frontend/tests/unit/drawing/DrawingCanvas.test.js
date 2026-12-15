import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'

vi.mock('@/modules/drawing/services/drawingService', () => ({
  getDrawings: vi.fn(), createDrawing: vi.fn(), updateDrawing: vi.fn(), deleteDrawing: vi.fn()
}))
vi.mock('@/composables/useDialog', () => ({ confirmDialog: vi.fn() }))

// jsdom has no canvas, so Konva cannot run here. The vue-konva components are replaced by plain
// elements that behave like the real ones as far as the page uses them: a node to ask, and events.
vi.mock('vue-konva', async () => {
  const { defineComponent, h } = await import('vue')
  const nodes = globalThis.__nodes = { stage: null, transformer: null }
  const make = (name, events = []) => defineComponent({
    name,
    props: { config: { type: Object, default: () => ({}) } },
    emits: events,
    setup(props, { slots, expose }) {
      const node = {
        attrs: props.config,
        toDataURL: (options) => `data:image/png;base64,${name}${options?.pixelRatio ?? ''}`,
        getPointerPosition: () => globalThis.__pointer ?? { x: 10, y: 20 },
        visible: vi.fn(function (value) { if (value === undefined) return this._visible ?? true; this._visible = value }),
        nodes: vi.fn(), getLayer: () => ({ batchDraw: vi.fn() })
      }
      if (name === 'Stage') nodes.stage = node
      if (name === 'Transformer') nodes.transformer = node
      expose({ getNode: () => node })
      return () => h('div', { class: `konva-${name}` }, slots.default?.())
    }
  })
  return {
    Stage: make('Stage', ['pointerdown', 'pointermove', 'pointerup']),
    Layer: make('Layer'),
    Line: make('Line'),
    Rect: make('Rect'),
    Image: make('Image', ['pointerdown', 'dragend', 'transformend']),
    Transformer: make('Transformer')
  }
})

class FakeImage {
  constructor() { this.width = 100; this.height = 100 }
  set src(value) { this._src = value; setTimeout(() => this.onload?.(), 0) }
  get src() { return this._src }
}

import * as service from '@/modules/drawing/services/drawingService'
import { confirmDialog } from '@/composables/useDialog'
import { useDrawingStore } from '@/modules/drawing/stores/drawingStore'
import { useDrawingState } from '@/modules/drawing/composables/useDrawingState'
import { serializeDrawing } from '@/modules/drawing/drawingData'
import DrawingCanvas from '@/modules/drawing/components/DrawingCanvas.vue'

const PNG = 'data:image/png;base64,AAAA'
let state
const mounted = []

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  vi.stubGlobal('Image', FakeImage)
  globalThis.__pointer = undefined
  state = useDrawingState()
  state.resetState()
  service.updateDrawing.mockResolvedValue()
})

afterEach(() => {
  // The state is shared, so a page that stayed mounted would react to the next test
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function mountCanvas(drawings = [{ id: 'a', title: 'Sketch', data: '' }]) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useDrawingStore()
  store.drawings = drawings
  store.activeId = drawings[0]?.id ?? null
  store.loaded = true
  const wrapper = mount(DrawingCanvas, { global: { plugins: [pinia] } })
  mounted.push(wrapper)
  await vi.advanceTimersByTimeAsync(5)
  await nextTick()
  return { wrapper, store }
}

const stage = (wrapper) => wrapper.findComponent({ name: 'Stage' })
const stroke = async (wrapper, to = { x: 30, y: 40 }) => {
  stage(wrapper).vm.$emit('pointerdown', { target: { attrs: { name: 'background' } }, evt: { target: {}, pointerId: 1 } })
  globalThis.__pointer = to
  stage(wrapper).vm.$emit('pointermove')
  stage(wrapper).vm.$emit('pointerup')
  await nextTick()
}

describe('the page', () => {
  it('has the toolbar, a canvas with a name, and a handle to resize it', async () => {
    const { wrapper } = await mountCanvas()
    expect(wrapper.find('[role="toolbar"]').exists()).toBe(true)
    expect(wrapper.find('[role="img"]').attributes('aria-label')).toBe('Drawing canvas')
    const handle = wrapper.find('.resize-handle')
    expect(handle.attributes('role')).toBe('button')
    expect(handle.attributes('tabindex')).toBe('0')
    expect(handle.attributes('aria-label')).toBe('Resize the canvas')
  })

  it('draws three layers: the paper, the strokes, and the pictures with their handles', async () => {
    const { wrapper } = await mountCanvas()
    expect(wrapper.findAll('.konva-Layer')).toHaveLength(3)
    expect(wrapper.find('.konva-Transformer').exists()).toBe(true)
  })

  it('shows the size of the canvas', async () => {
    const { wrapper } = await mountCanvas()
    expect(wrapper.find('.size').text()).toMatch(/^\d+ × \d+$/)
  })
})

describe('drawing', () => {
  it('adds a stroke from pointer down to pointer up', async () => {
    const { wrapper } = await mountCanvas()
    await stroke(wrapper)
    expect(state.lines).toHaveLength(1)
    expect(state.lines[0].points).toEqual([10, 20, 30, 40])
    expect(wrapper.findAll('.konva-Line')).toHaveLength(1)
  })

  it('does not take pointer events for the stroke, so a new one can start on top of it', async () => {
    const { wrapper } = await mountCanvas()
    await stroke(wrapper)
    const line = wrapper.findComponent({ name: 'Line' })
    expect(line.props('config').listening).toBe(false)
  })

  it('a press on a picture selects it and starts no stroke', async () => {
    const { wrapper } = await mountCanvas()
    stage(wrapper).vm.$emit('pointerdown', { target: { attrs: { name: 'image' } }, evt: { target: {}, pointerId: 1 } })
    expect(state.lines).toHaveLength(0)
  })

  it('a press on a handle of a picture starts no stroke and keeps the picture selected', async () => {
    const { wrapper } = await mountCanvas()
    state.selectedImageId.value = 'x'
    stage(wrapper).vm.$emit('pointerdown', { target: { attrs: { name: 'bottom-right _anchor' } }, evt: { target: {}, pointerId: 1 } })
    expect(state.lines).toHaveLength(0)
    expect(state.selectedImageId.value).toBe('x')
  })

  it('a press on the paper lets go of a selected picture', async () => {
    const { wrapper } = await mountCanvas()
    state.selectedImageId.value = 'x'
    await stroke(wrapper)
    expect(state.selectedImageId.value).toBeNull()
  })
})

describe('saving', () => {
  it('saves the strokes, the size and a preview as JSON after the delay', async () => {
    const { wrapper } = await mountCanvas()
    await stroke(wrapper)
    await vi.advanceTimersByTimeAsync(900)

    expect(service.updateDrawing).toHaveBeenCalledTimes(1)
    const saved = JSON.parse(service.updateDrawing.mock.calls[0][0].data)
    expect(saved.v).toBe(2)
    expect(saved.lines).toHaveLength(1)
    expect(saved.width).toBeGreaterThan(0)
    expect(saved.preview).toMatch(/^data:image\/png;base64,/)
  })

  it('hides the handles of a picture while the preview is taken', async () => {
    const { wrapper } = await mountCanvas()
    await stroke(wrapper)
    await vi.advanceTimersByTimeAsync(50)
    const transformer = globalThis.__nodes.transformer
    expect(transformer.visible).toHaveBeenCalledWith(false)
    expect(transformer.visible).toHaveBeenLastCalledWith(true)
  })

  it('saves once for several strokes in a row', async () => {
    const { wrapper } = await mountCanvas()
    await stroke(wrapper)
    await stroke(wrapper, { x: 50, y: 60 })
    await vi.advanceTimersByTimeAsync(900)
    expect(service.updateDrawing).toHaveBeenCalledTimes(1)
    expect(JSON.parse(service.updateDrawing.mock.calls[0][0].data).lines).toHaveLength(2)
  })

  it('saves nothing just because a drawing was opened', async () => {
    const data = serializeDrawing({ width: 640, height: 360, lines: [{ id: 'l', points: [1, 2, 3, 4], stroke: '#112233', strokeWidth: 3, lineCap: 'round', lineJoin: 'round', globalCompositeOperation: 'source-over' }], images: [] }, PNG)
    await mountCanvas([{ id: 'a', title: 'Sketch', data }])
    await vi.advanceTimersByTimeAsync(2000)
    expect(service.updateDrawing).not.toHaveBeenCalled()
  })

  it('saves a change to the size when the handle is let go', async () => {
    const { wrapper } = await mountCanvas()
    state.resizeStage(500, 300)
    state.finishResize()
    await nextTick()
    await vi.advanceTimersByTimeAsync(900)
    // An empty drawing is saved as nothing
    expect(service.updateDrawing).toHaveBeenCalledWith(expect.objectContaining({ data: '' }))
    expect(wrapper.find('.size').text()).toBe('500 × 300')
  })

  it('does not save when no drawing is open', async () => {
    const { wrapper } = await mountCanvas([])
    state.finishResize()
    await nextTick()
    await vi.advanceTimersByTimeAsync(900)
    expect(service.updateDrawing).not.toHaveBeenCalled()
    expect(wrapper.exists()).toBe(true)
  })
})

describe('opening drawings', () => {
  const lineData = (id) => serializeDrawing({
    width: 600, height: 400,
    lines: [{ id, points: [1, 2, 3, 4], stroke: '#112233', strokeWidth: 3, lineCap: 'round', lineJoin: 'round', globalCompositeOperation: 'source-over' }],
    images: []
  }, PNG)

  it('shows the strokes and the size of the open drawing', async () => {
    const { wrapper } = await mountCanvas([{ id: 'a', title: 'A', data: lineData('first') }])
    expect(state.lines.map(l => l.id)).toEqual(['first'])
    expect(wrapper.find('.size').text()).toBe('600 × 400')
  })

  it('shows another drawing when it is selected', async () => {
    const { wrapper, store } = await mountCanvas([{ id: 'a', title: 'A', data: lineData('first') }, { id: 'b', title: 'B', data: '' }])
    store.setActive('b')
    await vi.advanceTimersByTimeAsync(5)
    await nextTick()
    expect(state.lines).toHaveLength(0)
    expect(wrapper.findAll('.konva-Line')).toHaveLength(0)
  })

  it('opens a drawing from before this format as a picture', async () => {
    await mountCanvas([{ id: 'a', title: 'Old', data: PNG }])
    expect(state.images).toHaveLength(1)
    expect(state.images[0].src).toBe(PNG)
  })

  it('opens a damaged drawing as an empty one', async () => {
    await mountCanvas([{ id: 'a', title: 'Broken', data: '{"lines": 5, ' }])
    expect(state.lines).toHaveLength(0)
    expect(state.images).toHaveLength(0)
  })
})

describe('resizing the canvas', () => {
  it('follows the pointer while the handle is dragged, and saves when it is let go', async () => {
    const { wrapper } = await mountCanvas()
    await stroke(wrapper)
    await vi.advanceTimersByTimeAsync(900)
    service.updateDrawing.mockClear()
    const width = state.stageSize.width
    const height = state.stageSize.height

    const handle = wrapper.find('.resize-handle')
    await handle.trigger('pointerdown', { clientX: 100, clientY: 100, pointerId: 1 })
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 160, clientY: 140 }))
    await nextTick()
    expect(state.stageSize.width).toBe(width + 60)
    expect(state.stageSize.height).toBe(height + 40)
    expect(service.updateDrawing).not.toHaveBeenCalled()

    window.dispatchEvent(new MouseEvent('pointerup'))
    await nextTick()
    await vi.advanceTimersByTimeAsync(900)
    expect(JSON.parse(service.updateDrawing.mock.calls[0][0].data).width).toBe(width + 60)
  })

  it('changes with the arrow keys, five times as much with Shift', async () => {
    const { wrapper } = await mountCanvas()
    const width = state.stageSize.width
    const handle = wrapper.find('.resize-handle')
    await handle.trigger('keydown', { key: 'ArrowRight' })
    expect(state.stageSize.width).toBe(width + 20)
    await handle.trigger('keydown', { key: 'ArrowLeft', shiftKey: true })
    expect(state.stageSize.width).toBe(width - 80)
    await handle.trigger('keydown', { key: 'x' })
    expect(state.stageSize.width).toBe(width - 80)
  })

  it('stops listening to the pointer when the page is left in the middle of a drag', async () => {
    const { wrapper } = await mountCanvas()
    const remove = vi.spyOn(window, 'removeEventListener')
    await wrapper.find('.resize-handle').trigger('pointerdown', { clientX: 0, clientY: 0, pointerId: 1 })
    wrapper.unmount()
    expect(remove).toHaveBeenCalledWith('pointermove', expect.any(Function))
    expect(remove).toHaveBeenCalledWith('pointerup', expect.any(Function))
  })
})

describe('clearing', () => {
  it('asks first and keeps the drawing when the user cancels', async () => {
    const { wrapper } = await mountCanvas()
    await stroke(wrapper)
    confirmDialog.mockResolvedValue(false)
    await wrapper.find('button[aria-label="Clear canvas"]').trigger('click')
    await flushPromises()
    expect(confirmDialog).toHaveBeenCalledWith(expect.objectContaining({ title: 'Clear the canvas?' }))
    expect(state.lines).toHaveLength(1)
  })

  it('empties the canvas and saves nothing as the drawing when confirmed', async () => {
    const { wrapper } = await mountCanvas()
    await stroke(wrapper)
    await vi.advanceTimersByTimeAsync(900)
    service.updateDrawing.mockClear()

    confirmDialog.mockResolvedValue(true)
    await wrapper.find('button[aria-label="Clear canvas"]').trigger('click')
    await flushPromises()
    await vi.advanceTimersByTimeAsync(900)

    expect(state.lines).toHaveLength(0)
    expect(service.updateDrawing).toHaveBeenCalledWith(expect.objectContaining({ data: '' }))
  })
})

describe('exporting', () => {
  it('lets go of a selected picture and downloads the canvas as a PNG', async () => {
    const { wrapper } = await mountCanvas()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    state.selectedImageId.value = 'x'
    await wrapper.find('button[aria-label="Save as PNG"]').trigger('click')
    await nextTick()
    await nextTick()
    expect(click).toHaveBeenCalled()
    click.mockRestore()
  })
})

describe('problems', () => {
  it('tells the user about a file that is no picture, and can be dismissed', async () => {
    const { wrapper } = await mountCanvas()
    const input = wrapper.find('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: [new File(['x'], 'a.txt', { type: 'text/plain' })], configurable: true })
    await input.trigger('change')
    await flushPromises()
    expect(wrapper.find('[role="alert"]').text()).toContain('Choose a picture file')
    await wrapper.find('[role="alert"] button').trigger('click')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })
})

describe('page actions', () => {
  it('creates a drawing with New', async () => {
    const { wrapper } = await mountCanvas()
    service.createDrawing.mockResolvedValue({ id: 'n', title: 'Drawing 2', data: '' })
    await wrapper.find('.page-actions button').trigger('click')
    await flushPromises()
    expect(service.createDrawing).toHaveBeenCalled()
  })

  it('cannot delete when no drawing is selected', async () => {
    const { wrapper } = await mountCanvas([])
    expect(wrapper.find('.page-actions button[aria-label="Delete"]').attributes('disabled')).toBeDefined()
  })

  it('asks before deleting the selected drawing', async () => {
    const { wrapper } = await mountCanvas()
    confirmDialog.mockResolvedValue(false)
    await wrapper.find('.page-actions button[aria-label="Delete"]').trigger('click')
    await flushPromises()
    expect(confirmDialog).toHaveBeenCalledWith(expect.objectContaining({ title: 'Delete drawing?' }))
    expect(service.deleteDrawing).not.toHaveBeenCalled()
  })
})
