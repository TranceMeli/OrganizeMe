import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import DrawingToolbar from '@/modules/drawing/components/DrawingToolbar.vue'
import { useDrawingState } from '@/modules/drawing/composables/useDrawingState'

class FakeImage {
  constructor() { this.width = 100; this.height = 100 }
  set src(value) { this._src = value; setTimeout(() => this.onload?.(), 0) }
  get src() { return this._src }
}

let state
beforeEach(() => {
  vi.stubGlobal('Image', FakeImage)
  state = useDrawingState()
  state.resetState()
})

const mountBar = () => mount(DrawingToolbar)
const button = (wrapper, name) => wrapper.find(`button[aria-label="${name}"]`)

describe('the toolbar', () => {
  it('has groups for the tool, the options, the line cap, the picture and the actions', () => {
    const wrapper = mountBar()
    expect(wrapper.attributes('role')).toBe('toolbar')
    for (const name of ['Drawing tool', 'Line cap', 'Picture', 'Actions']) {
      expect(wrapper.find(`[aria-label="${name}"]`).exists(), name).toBe(true)
    }
  })

  it('names every control for screen readers', () => {
    const wrapper = mountBar()
    for (const name of ['Pen', 'Eraser', 'Butt cap', 'Round cap', 'Square cap', 'Insert image', 'Clear canvas', 'Save as PNG']) {
      expect(button(wrapper, name).exists(), name).toBe(true)
    }
    expect(wrapper.find('input[type="color"]').attributes('aria-label')).toBe('Color')
    expect(wrapper.find('input[type="range"]').attributes('aria-label')).toBe('Brush size')
  })

  it('marks the pen and the round cap as chosen at the start', () => {
    const wrapper = mountBar()
    expect(button(wrapper, 'Pen').attributes('aria-pressed')).toBe('true')
    expect(button(wrapper, 'Eraser').attributes('aria-pressed')).toBe('false')
    expect(button(wrapper, 'Round cap').attributes('aria-pressed')).toBe('true')
    expect(button(wrapper, 'Butt cap').attributes('aria-pressed')).toBe('false')
  })

  it('switches between pen and eraser', async () => {
    const wrapper = mountBar()
    await button(wrapper, 'Eraser').trigger('click')
    expect(state.tool.value).toBe('eraser')
    expect(button(wrapper, 'Eraser').attributes('aria-pressed')).toBe('true')
    await button(wrapper, 'Pen').trigger('click')
    expect(state.tool.value).toBe('pen')
  })

  it('chooses the line cap, one at a time', async () => {
    const wrapper = mountBar()
    await button(wrapper, 'Square cap').trigger('click')
    expect(state.lineCap.value).toBe('square')
    expect(button(wrapper, 'Square cap').attributes('aria-pressed')).toBe('true')
    expect(button(wrapper, 'Round cap').attributes('aria-pressed')).toBe('false')
  })

  it('sets the colour and the brush size, and shows the size as a number', async () => {
    const wrapper = mountBar()
    await wrapper.find('input[type="color"]').setValue('#ff0000')
    await wrapper.find('input[type="range"]').setValue('17')
    expect(state.color.value).toBe('#ff0000')
    expect(state.brushSize.value).toBe(17)
    expect(wrapper.find('.value').text()).toBe('17')
    expect(wrapper.find('input[type="range"]').attributes('min')).toBe('1')
    expect(wrapper.find('input[type="range"]').attributes('max')).toBe('50')
  })

  it('asks for clearing and saving through events', async () => {
    const wrapper = mountBar()
    await button(wrapper, 'Clear canvas').trigger('click')
    await button(wrapper, 'Save as PNG').trigger('click')
    expect(wrapper.emitted('reset')).toHaveLength(1)
    expect(wrapper.emitted('save')).toHaveLength(1)
  })

  it('offers to remove a picture only while one is selected', async () => {
    const wrapper = mountBar()
    expect(button(wrapper, 'Remove selected image').exists()).toBe(false)

    const input = wrapper.find('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: [new File(['x'], 'a.png', { type: 'image/png' })], configurable: true })
    await input.trigger('change')
    await vi.waitFor(() => expect(state.images).toHaveLength(1))
    await wrapper.vm.$nextTick()
    expect(button(wrapper, 'Remove selected image').exists()).toBe(true)

    await button(wrapper, 'Remove selected image').trigger('click')
    expect(state.images).toHaveLength(0)
    await wrapper.vm.$nextTick()
    expect(button(wrapper, 'Remove selected image').exists()).toBe(false)
  })

  it('reports a file that is no picture instead of failing quietly', async () => {
    const wrapper = mountBar()
    const input = wrapper.find('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: [new File(['x'], 'a.txt', { type: 'text/plain' })], configurable: true })
    await input.trigger('change')
    await vi.waitFor(() => expect(wrapper.emitted('problem')).toBeTruthy())
    expect(wrapper.emitted('problem')[0][0]).toBe('Choose a picture file')
    expect(state.images).toHaveLength(0)
  })

  it('opens the file picker from the button', async () => {
    const wrapper = mountBar()
    const click = vi.spyOn(wrapper.find('input[type="file"]').element, 'click').mockImplementation(() => {})
    await button(wrapper, 'Insert image').trigger('click')
    expect(click).toHaveBeenCalled()
  })

  it('does nothing when the file picker is closed without a file', async () => {
    const wrapper = mountBar()
    const input = wrapper.find('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: [], configurable: true })
    await input.trigger('change')
    expect(state.images).toHaveLength(0)
    expect(wrapper.emitted('problem')).toBeUndefined()
  })
})
