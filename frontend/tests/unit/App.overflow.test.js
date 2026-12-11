import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { h } from 'vue'

// With only four real tools the overflow of the tab column cannot be reached, so the registry is
// replaced by eight small made-up tools.
vi.mock('@/modules/registry', () => {
  const page = { render: () => h('div') }
  const tool = (n) => ({
    id: `t${n}`, label: `Tool ${n}`, short: `T${n}`, description: 'A made-up tool.', defaultOn: true, shortcut: n,
    icon: 'M1 1h2', left: page, right: page, useStore: () => () => ({ loaded: true }),
    load: async () => {}, count: () => 1, create: () => {}, headings: () => ({ left: 'L', right: 'R', count: '1' }), empty: null
  })
  const tools = [1, 2, 3, 4, 5, 6, 7, 8].map(tool).map(t => ({ ...t, useStore: () => ({ loaded: true }) }))
  return { tools, toolById: (id) => tools.find(t => t.id === id), starterSets: [{ id: 'all', label: 'All', note: '', tools: tools.map(t => t.id) }] }
})
vi.mock('@/services/settingsService', () => ({ getSettings: vi.fn(), saveSettings: vi.fn() }))

const settingsService = await import('@/services/settingsService')
const { default: App } = await import('@/App.vue')

const mounted = []
async function mountApp(enabled) {
  settingsService.getSettings.mockResolvedValue({
    tools: { order: ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8'], enabled, seen: ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8'], welcomed: true }
  })
  const wrapper = mount(App, { global: { plugins: [createPinia()] }, attachTo: document.body })
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}
const labels = (wrapper) => wrapper.findAll('.tab:not(.tab-tools)').map(t => t.attributes('aria-label'))

beforeEach(() => { settingsService.saveSettings.mockResolvedValue() })
afterEach(() => mounted.splice(0).forEach(w => w.unmount()))

describe('tab column with many tools', () => {
  it('shows all tabs up to six tools, without a "more" tab', async () => {
    const wrapper = await mountApp(['t1', 't2', 't3', 't4', 't5', 't6'])
    expect(labels(wrapper)).toHaveLength(6)
    expect(wrapper.findAll('.tab-tools')).toHaveLength(1)
  })

  it('shows five tabs and "+N more" from seven tools on', async () => {
    const wrapper = await mountApp(['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8'])
    expect(labels(wrapper)).toEqual(['Tool 1', 'Tool 2', 'Tool 3', 'Tool 4', 'Tool 5'])

    const more = wrapper.findAll('.tab-tools')[0]
    expect(more.attributes('aria-label')).toBe('3 more tools')
    expect(more.find('.tab-more').text()).toBe('+3')
  })

  it('opens the dialog from the "+N more" tab', async () => {
    const wrapper = await mountApp(['t1', 't2', 't3', 't4', 't5', 't6', 't7'])
    await wrapper.findAll('.tab-tools')[0].trigger('click')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(true)
  })

  it('keeps a tab for the open tool even when it is beyond the fifth', async () => {
    localStorage.setItem('organizeme-ui', JSON.stringify({ tool: 't7' }))
    const wrapper = await mountApp(['t1', 't2', 't3', 't4', 't5', 't6', 't7'])
    expect(labels(wrapper)).toEqual(['Tool 1', 'Tool 2', 'Tool 3', 'Tool 4', 'Tool 7'])
    expect(wrapper.find('.tab.active').attributes('aria-label')).toBe('Tool 7')
  })

  it('still opens a hidden-by-overflow tool with its shortcut', async () => {
    const wrapper = await mountApp(['t1', 't2', 't3', 't4', 't5', 't6', 't7'])
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit6', altKey: true, bubbles: true, cancelable: true }))
    await flushPromises()
    expect(wrapper.find('.tab.active').attributes('aria-label')).toBe('Tool 6')
  })
})
