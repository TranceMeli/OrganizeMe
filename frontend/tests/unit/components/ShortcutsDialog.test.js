import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('@/services/settingsService', () => ({ getSettings: vi.fn(), saveSettings: vi.fn() }))

import * as service from '@/services/settingsService'
import ShortcutsDialog from '@/components/ShortcutsDialog.vue'
import { useSettingsStore } from '@/stores/settingsStore'

const ALL = ['notebook', 'drawing', 'todo', 'code', 'calendar', 'links']
let wrapper

async function open(enabled = ALL) {
  setActivePinia(createPinia())
  service.saveSettings.mockResolvedValue()
  service.getSettings.mockResolvedValue({ tools: { order: ALL, enabled, seen: ALL, welcomed: true } })
  await useSettingsStore().load()
  wrapper = mount(ShortcutsDialog, { attachTo: document.body })
}
const rows = () => wrapper.findAll('tbody tr').map(r => r.findAll('td').map(c => c.text()))

beforeEach(() => vi.clearAllMocks())
afterEach(() => wrapper?.unmount())

describe('ShortcutsDialog', () => {
  it('is a labelled modal dialog with a table', async () => {
    await open()
    const dialog = wrapper.find('[role="dialog"]')
    expect(dialog.attributes('aria-modal')).toBe('true')
    expect(dialog.attributes('aria-labelledby')).toBe('kd-heading')
    expect(wrapper.find('#kd-heading').text()).toBe('Keyboard shortcuts')
    expect(wrapper.findAll('th').map(h => h.attributes('scope'))).toEqual(['col', 'col'])
  })

  it('lists a shortcut for every tool that is shown, then the general ones', async () => {
    await open()
    expect(rows()).toEqual([
      ['Alt+1', 'Open Notebook'], ['Alt+2', 'Open Drawing'], ['Alt+3', 'Open Todos'], ['Alt+4', 'Open Code'],
      ['Alt+5', 'Open Calendar'], ['Alt+6', 'Open Links'],
      ['Alt+N', 'New item in the current tool'], ['Alt+Q', 'Quick add a note, todo or event'],
      ['Alt+S', 'Search all tools'], ['?', 'Show this list'], ['Esc', 'Close a dialog']
    ])
  })

  it('leaves out a hidden tool, and keeps the digit of the others', async () => {
    await open(['notebook', 'calendar'])
    const text = rows().map(r => r.join(' '))
    expect(text).toContain('Alt+1 Open Notebook')
    expect(text).toContain('Alt+5 Open Calendar')
    expect(text.some(line => /Todos|Drawing|Links|Code/.test(line))).toBe(false)
  })

  it('leaves out quick add when no shown tool takes part', async () => {
    await open(['code'])
    expect(rows().map(r => r[0])).not.toContain('Alt+Q')
  })

  it('closes with the button, with Escape and with a click on the backdrop, and focuses Close first', async () => {
    await open()
    expect(document.activeElement).toBe(wrapper.find('.kd-close').element)
    await wrapper.find('.kd-close').trigger('click')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await wrapper.find('.kd-backdrop').trigger('mousedown')
    expect(wrapper.emitted('close')).toHaveLength(3)
  })
})
