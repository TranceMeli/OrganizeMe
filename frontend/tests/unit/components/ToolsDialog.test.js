import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'

vi.mock('@/services/settingsService', () => ({ getSettings: vi.fn(), saveSettings: vi.fn() }))

import * as service from '@/services/settingsService'
import ToolsDialog from '@/components/ToolsDialog.vue'
import { useSettingsStore } from '@/stores/settingsStore'

let wrapper
let store

import { tools } from '@/modules/registry'

const ALL = tools.map(tool => tool.id)
const FOUR = ALL.slice(0, 4) // the newer tools stay hidden

async function open(tools = {}) {
  setActivePinia(createPinia())
  service.saveSettings.mockResolvedValue()
  service.getSettings.mockResolvedValue({
    tools: { order: ALL, enabled: ALL, seen: ALL, welcomed: true, ...tools }
  })
  store = useSettingsStore()
  await store.load()
  wrapper = mount(ToolsDialog, { attachTo: document.body, global: { plugins: [] } })
  await nextTick()
  await nextTick()
}

const row = (id) => wrapper.find(`[data-tool="${id}"]`)
const names = (selector) => wrapper.findAll(`${selector} .tool-row`).map(r => r.attributes('data-tool'))

beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); vi.clearAllMocks() })
afterEach(() => { wrapper?.unmount(); vi.useRealTimers() })

describe('ToolsDialog', () => {
  it('is a labelled modal dialog with a description', async () => {
    await open()
    const panel = wrapper.find('[role="dialog"]')
    expect(panel.attributes('aria-modal')).toBe('true')
    expect(wrapper.find(`#${panel.attributes('aria-labelledby')}`).text()).toBe('Your tools')
    expect(wrapper.find(`#${panel.attributes('aria-describedby')}`).text()).toContain('keep everything you wrote')
  })

  it('lists the tools in the book in the saved order, and the others below', async () => {
    await open({ order: ['code', 'notebook', 'drawing', 'todo'], enabled: ['code', 'todo'] })
    expect(names('[aria-label="Tools in your book"]')).toEqual(['code', 'todo'])
    // A tool the saved order does not know yet joins the hidden ones
    expect(names('[aria-label="Tools not in your book"]')).toEqual(['notebook', 'drawing', 'calendar', 'links'])
  })

  it('has no "not in your book" list while every tool is shown', async () => {
    await open()
    expect(wrapper.text()).not.toContain('Not in your book')
  })

  it('gives every switch a name and reports its state', async () => {
    await open({ enabled: ['notebook', 'todo'] })
    const on = row('notebook').find('input')
    const off = row('drawing').find('input')

    expect(on.attributes('role')).toBe('switch')
    expect(on.attributes('aria-label')).toBe('Show Notebook')
    expect(on.element.checked).toBe(true)
    expect(off.element.checked).toBe(false)
  })

  it('hides a tool with its switch, and shows it again', async () => {
    await open()
    await row('drawing').find('input').trigger('change')
    expect(store.enabledIds).not.toContain('drawing')
    expect(names('[aria-label="Tools not in your book"]')).toEqual(['drawing'])

    await row('drawing').find('input').trigger('change')
    expect(store.enabledIds).toContain('drawing')
  })

  it('locks the last tool, and says why', async () => {
    await open({ enabled: ['todo'] })
    const last = row('todo').find('input')

    expect(last.attributes('disabled')).toBeDefined()
    expect(wrapper.find('#tools-last').text()).toContain('At least one tool')
    expect(last.attributes('aria-describedby')).toBe('tools-last')
  })

  it('does not lock anything while two tools are shown', async () => {
    await open({ enabled: ['todo', 'code'] })
    expect(wrapper.find('#tools-last').exists()).toBe(false)
    expect(row('todo').find('input').attributes('disabled')).toBeUndefined()
  })

  it('moves a tool up and down, with named buttons', async () => {
    await open({ enabled: FOUR })
    await wrapper.find('[aria-label="Move Drawing down"]').trigger('click')
    expect(store.enabledIds).toEqual(['notebook', 'todo', 'drawing', 'code'])

    await wrapper.find('[aria-label="Move Code up"]').trigger('click')
    expect(store.enabledIds).toEqual(['notebook', 'todo', 'code', 'drawing'])
    expect(wrapper.find('[role="status"].sr-only').text()).toContain('Code moved to place 3 of 4')
  })

  it('disables the buttons that cannot move further', async () => {
    await open({ enabled: FOUR })
    expect(wrapper.find('[aria-label="Move Notebook up"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[aria-label="Move Code down"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[aria-label="Move Drawing up"]').attributes('disabled')).toBeUndefined()
  })

  it('has no move buttons for hidden tools', async () => {
    await open({ enabled: ['notebook', 'todo'] })
    expect(row('drawing').find('.mover').exists()).toBe(false)
  })

  it('applies a starter set and marks the one that matches', async () => {
    await open()
    const developer = wrapper.findAll('.starter').find(b => b.text().includes('Developer'))
    await developer.trigger('click')

    expect([...store.enabledIds].sort()).toEqual(['code', 'notebook', 'todo'])
    expect(developer.attributes('aria-pressed')).toBe('true')
    expect(wrapper.findAll('.starter').find(b => b.text().includes('Everything')).attributes('aria-pressed')).toBe('false')
  })

  it('saves what the user chose, once', async () => {
    await open()
    await row('code').find('input').trigger('change')
    await row('todo').find('input').trigger('change')
    await vi.advanceTimersByTimeAsync(500)
    expect(service.saveSettings).toHaveBeenCalledTimes(1)
  })

  it('shows a "New" badge for tools the diary has not seen, and remembers that they were seen', async () => {
    await open({ seen: ['notebook', 'drawing', 'todo'] })
    expect(row('code').find('.badge-new').exists()).toBe(true)
    expect(row('todo').find('.badge-new').exists()).toBe(false)
    expect(store.seen).toContain('code')
  })

  it('tells the user where the choice is kept', async () => {
    await open()
    expect(wrapper.find('.tools-saved').text()).toContain('Saved in your diary database')
  })

  it('closes with Done and with Escape', async () => {
    await open()
    await wrapper.find('.btn-done').trigger('click')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(wrapper.emitted('close')).toHaveLength(2)
  })

  it('closes when the backdrop is clicked, but not the panel', async () => {
    await open()
    await wrapper.find('.tools-panel').trigger('mousedown')
    expect(wrapper.emitted('close')).toBeUndefined()
    await wrapper.find('.tools-backdrop').trigger('mousedown')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('puts the focus inside, and keeps it there with Tab', async () => {
    await open()
    expect(wrapper.find('.tools-panel').element.contains(document.activeElement)).toBe(true)

    wrapper.find('.btn-done').element.focus()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', cancelable: true }))
    expect(document.activeElement).toBe(wrapper.find('.starter').element)
  })

  it('keeps the focus on the switch when its tool moves to the other list', async () => {
    await open()
    row('drawing').find('input').element.focus()
    await row('drawing').find('input').trigger('change')
    await nextTick()
    await nextTick()
    expect(document.activeElement).toBe(row('drawing').find('input').element)
  })
})
