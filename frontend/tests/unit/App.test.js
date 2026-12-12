import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { stubMatchMedia } from './setup.js'

// The tool pages are replaced by stubs: Monaco, TipTap and the canvas need a real browser and
// are covered by the end-to-end tests. What is tested here is the book around them.
const stub = vi.hoisted(() => ({ make: null }))
vi.mock('vue', async (importOriginal) => {
  const vue = await importOriginal()
  stub.make = (name) => vue.defineComponent({ name, render: () => vue.h('div', { class: `stub-${name}` }, name) })
  return vue
})
for (const path of [
  '@/modules/entries/components/EntryEditor.vue', '@/modules/entries/components/EntryPreview.vue',
  '@/modules/drawing/components/DrawingCanvas.vue', '@/modules/drawing/components/DrawingPreview.vue',
  '@/modules/todo/components/TodoEditor.vue', '@/modules/todo/components/TodoPreview.vue',
  '@/modules/code/components/CodeEditor.vue', '@/modules/code/components/CodePreview.vue'
]) {
  const name = path.split('/').pop().replace('.vue', '')
  // __esModule tells defineAsyncComponent to unwrap `default`; without it Vue inspects the module itself
  vi.doMock(path, () => ({ __esModule: true, default: stub.make(name) }))
}

vi.mock('@/modules/entries/services/entryService', () => ({ getEntries: vi.fn(), createEntry: vi.fn(), updateEntry: vi.fn(), deleteEntry: vi.fn() }))
vi.mock('@/modules/drawing/services/drawingService', () => ({ getDrawings: vi.fn(), createDrawing: vi.fn(), updateDrawing: vi.fn(), deleteDrawing: vi.fn() }))
vi.mock('@/modules/todo/services/todoService', () => ({ getTodos: vi.fn(), createTodo: vi.fn(), updateTodo: vi.fn(), deleteTodo: vi.fn() }))
vi.mock('@/modules/code/services/codeService', () => ({ getSnippets: vi.fn(), createSnippet: vi.fn(), updateSnippet: vi.fn(), deleteSnippet: vi.fn() }))
vi.mock('@/services/settingsService', () => ({ getSettings: vi.fn(), saveSettings: vi.fn() }))

const entries = await import('@/modules/entries/services/entryService')
const drawings = await import('@/modules/drawing/services/drawingService')
const todos = await import('@/modules/todo/services/todoService')
const snippets = await import('@/modules/code/services/codeService')
const settingsService = await import('@/services/settingsService')
const { useSettingsStore } = await import('@/stores/settingsStore')
const { default: App } = await import('@/App.vue')

const entry = { id: 'e1', title: 'Shopping list', content: '<p>x</p>', mode: 'richtext', created_at: '2026-11-17 10:00:00' }

// App.vue listens on `document`, so every mounted app has to be unmounted again.
// Otherwise the listeners of earlier tests would answer the shortcuts of later ones.
const mounted = []

async function mountApp() {
  const pinia = createPinia()
  const wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
  wrapper.pinia = pinia
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

afterEach(() => {
  mounted.splice(0).forEach(w => w.unmount())
})

const press = (code, extra = {}) =>
  document.dispatchEvent(new KeyboardEvent('keydown', { code, altKey: true, bubbles: true, cancelable: true, ...extra }))

beforeEach(() => {
  vi.clearAllMocks()
  stubMatchMedia(false)
  entries.getEntries.mockResolvedValue([entry])
  drawings.getDrawings.mockResolvedValue([{ id: 'd1', title: 'Sketch', data: '' }])
  todos.getTodos.mockResolvedValue([{ id: 't1', title: 'A', done: 0 }, { id: 't2', title: 'B', done: 1 }])
  snippets.getSnippets.mockResolvedValue([{ id: 's1', title: 'Fib', code: '', language: 'javascript' }])
  // An existing diary with all four tools; the welcome page has its own tests
  settingsService.getSettings.mockResolvedValue({
    tools: { order: ['notebook', 'drawing', 'todo', 'code', 'calendar', 'links'], enabled: ['notebook', 'drawing', 'todo', 'code'], seen: ['notebook', 'drawing', 'todo', 'code', 'calendar', 'links'], welcomed: true }
  })
  settingsService.saveSettings.mockResolvedValue()
})

describe('start-up', () => {
  it('opens the notebook with its two pages', async () => {
    const wrapper = await mountApp()

    expect(wrapper.find('.book').attributes('data-tool')).toBe('notebook')
    expect(wrapper.findAll('.pg-head h2').map(h => h.text())).toEqual(['Today', 'Entries'])
    expect(wrapper.find('.stub-EntryEditor').exists()).toBe(true)
    expect(wrapper.find('.stub-EntryPreview').exists()).toBe(true)
  })

  it('loads all four collections once', async () => {
    await mountApp()
    for (const call of [entries.getEntries, drawings.getDrawings, todos.getTodos, snippets.getSnippets]) {
      expect(call).toHaveBeenCalledTimes(1)
    }
  })

  it('shows a loading skeleton until the data has arrived', async () => {
    let release
    entries.getEntries.mockReturnValue(new Promise(resolve => { release = () => resolve([entry]) }))

    const wrapper = mount(App, { global: { plugins: [createPinia()] }, attachTo: document.body })
    mounted.push(wrapper)
    await flushPromises()
    expect(wrapper.find('.skeleton').exists()).toBe(true)

    release()
    await flushPromises()
    expect(wrapper.find('.skeleton').exists()).toBe(false)
  })

  it('shows the date and the number of entries in the page headers', async () => {
    const wrapper = await mountApp()
    expect(wrapper.find('.pg-sub').text()).toMatch(/\w+, \w+ \d+/)
    expect(wrapper.findAll('.pg-sub')[1].text()).toBe('1 entry')
  })

  it('has a save status region', async () => {
    const wrapper = await mountApp()
    expect(wrapper.find('.save[role="status"]').exists()).toBe(true)
  })
})

describe('tabs', () => {
  it('has one labelled tab per tool, and the notebook is current', async () => {
    const wrapper = await mountApp()
    const tabs = wrapper.findAll('.tab:not(.tab-tools)')

    expect(tabs.map(t => t.attributes('aria-label'))).toEqual(['Notebook', 'Drawing', 'Todos', 'Code'])
    expect(tabs[0].attributes('aria-current')).toBe('page')
    expect(tabs[1].attributes('aria-current')).toBeUndefined()
  })

  it('switches the tool, its pages and its accent when a tab is clicked', async () => {
    const wrapper = await mountApp()
    await wrapper.findAll('.tab:not(.tab-tools)')[2].trigger('click')
    // The pages of a tool are loaded the first time it opens
    await flushPromises()

    expect(wrapper.find('.book').attributes('data-tool')).toBe('todo')
    expect(wrapper.findAll('.pg-head h2').map(h => h.text())).toEqual(['To do', 'Progress'])
    expect(wrapper.find('.stub-TodoEditor').exists()).toBe(true)
    expect(wrapper.find('.stub-EntryEditor').exists()).toBe(false)
  })

  it('shows the counts of the current tool', async () => {
    const wrapper = await mountApp()
    await wrapper.findAll('.tab:not(.tab-tools)')[2].trigger('click')
    expect(wrapper.findAll('.pg-sub')[1].text()).toBe('1 open')
  })

  it('gives every tab a tooltip with its shortcut, except the current one', async () => {
    const wrapper = await mountApp()
    const tips = wrapper.findAll('.tab-slot:not(.tab-slot-tools) .tip').map(t => t.text())

    expect(tips).toEqual(['Drawing · Alt+2', 'Todos · Alt+3', 'Code · Alt+4'])
  })

  it('declares the shortcut for assistive technology', async () => {
    const wrapper = await mountApp()
    expect(wrapper.findAll('.tab:not(.tab-tools)').map(t => t.attributes('aria-keyshortcuts'))).toEqual(['Alt+1', 'Alt+2', 'Alt+3', 'Alt+4'])
  })
})

describe('keyboard shortcuts', () => {
  it.each([
    ['Digit1', 'notebook'], ['Digit2', 'drawing'], ['Digit3', 'todo'], ['Digit4', 'code']
  ])('Alt+%s opens %s', async (code, tool) => {
    const wrapper = await mountApp()
    press(code)
    await flushPromises()
    expect(wrapper.find('.book').attributes('data-tool')).toBe(tool)
  })

  it('prevents the browser default for a handled shortcut', async () => {
    await mountApp()
    const event = new KeyboardEvent('keydown', { code: 'Digit2', altKey: true, cancelable: true })
    document.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
  })

  it('ignores the digits without Alt, so typing is not affected', async () => {
    const wrapper = await mountApp()
    press('Digit2', { altKey: false })
    await flushPromises()
    expect(wrapper.find('.book').attributes('data-tool')).toBe('notebook')
  })

  it('leaves Ctrl+Alt and Meta combinations to the system', async () => {
    const wrapper = await mountApp()
    press('Digit2', { ctrlKey: true })
    press('Digit3', { metaKey: true })
    await flushPromises()
    expect(wrapper.find('.book').attributes('data-tool')).toBe('notebook')
  })

  it('Alt+N creates an entry in the notebook', async () => {
    entries.createEntry.mockResolvedValue({ ...entry, id: 'new', title: 'Entry 2' })
    await mountApp()

    press('KeyN')
    await flushPromises()
    expect(entries.createEntry).toHaveBeenCalledTimes(1)
  })

  it('Alt+N creates a snippet in the code tool', async () => {
    snippets.createSnippet.mockResolvedValue({ id: 'new', title: 'Snippet 2', code: '', language: 'javascript' })
    await mountApp()
    press('Digit4')
    await flushPromises()

    press('KeyN')
    await flushPromises()
    expect(snippets.createSnippet).toHaveBeenCalledTimes(1)
    expect(entries.createEntry).not.toHaveBeenCalled()
  })

  it('stops listening when the app is removed', async () => {
    const wrapper = await mountApp()
    wrapper.unmount()
    press('KeyN')
    await flushPromises()
    expect(entries.createEntry).not.toHaveBeenCalled()
  })
})

describe('empty states', () => {
  it('invites the user to write a first entry when there are none', async () => {
    entries.getEntries.mockResolvedValue([])
    const wrapper = await mountApp()

    expect(wrapper.find('.empty-state h3').text()).toBe('Your first page is waiting')
    expect(wrapper.find('.stub-EntryEditor').exists()).toBe(false)
    expect(wrapper.findAll('.pg-sub')[1].text()).toBe('0 entries')
  })

  it('creates the first entry from the empty state', async () => {
    entries.getEntries.mockResolvedValue([])
    entries.createEntry.mockResolvedValue({ ...entry, id: 'first' })
    const wrapper = await mountApp()

    await wrapper.find('.empty-state button').trigger('click')
    await flushPromises()

    expect(entries.createEntry).toHaveBeenCalledTimes(1)
    expect(wrapper.find('.empty-state').exists()).toBe(false)
    expect(wrapper.find('.stub-EntryEditor').exists()).toBe(true)
  })

  it.each([
    [1, drawings, 'getDrawings', 'Start your first sketch'],
    [3, snippets, 'getSnippets', 'Save your first snippet']
  ])('tab %i shows its own empty state', async (index, service, method, headline) => {
    service[method].mockResolvedValue([])
    const wrapper = await mountApp()
    await wrapper.findAll('.tab:not(.tab-tools)')[index].trigger('click')

    expect(wrapper.find('.empty-state h3').text()).toBe(headline)
  })

  it('does not replace the todo editor, which already invites input', async () => {
    todos.getTodos.mockResolvedValue([])
    const wrapper = await mountApp()
    await wrapper.findAll('.tab:not(.tab-tools)')[2].trigger('click')
    await flushPromises()

    expect(wrapper.find('.empty-state').exists()).toBe(false)
    expect(wrapper.find('.stub-TodoEditor').exists()).toBe(true)
  })
})

describe('server errors', () => {
  it('explains the problem and offers to try again', async () => {
    entries.getEntries.mockRejectedValue(new TypeError('Failed to fetch'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const wrapper = await mountApp()

    const banner = wrapper.find('.load-error')
    expect(banner.attributes('role')).toBe('alert')
    expect(banner.text()).toContain("Can't reach the server")
    expect(banner.text()).toContain('npm start')
    expect(wrapper.find('.pg-note').text()).toContain('Nothing to show')
  })

  it('loads again and removes the banner when Try again works', async () => {
    entries.getEntries.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const wrapper = await mountApp()

    await wrapper.find('.load-error button').trigger('click')
    await flushPromises()

    expect(wrapper.find('.load-error').exists()).toBe(false)
    expect(wrapper.find('.stub-EntryEditor').exists()).toBe(true)
  })
})

describe('appearance settings', () => {
  it('switches to night mode and remembers it', async () => {
    const wrapper = await mountApp()
    await wrapper.find('.switch input').setValue(true)

    expect(wrapper.find('.layout').classes()).toContain('dark')
    expect(JSON.parse(localStorage.getItem('organizeme-ui')).dark).toBe(true)
  })

  it('starts in night mode when it was saved', async () => {
    localStorage.setItem('organizeme-ui', JSON.stringify({ dark: true }))
    const wrapper = await mountApp()
    expect(wrapper.find('.layout').classes()).toContain('dark')
  })

  it('switches the entry text between handwriting and easy-read', async () => {
    const wrapper = await mountApp()
    const [handwriting, easy] = wrapper.findAll('.topbar-controls .seg button')

    expect(handwriting.attributes('aria-pressed')).toBe('true')
    await easy.trigger('click')

    expect(wrapper.find('.layout').classes()).toContain('easy')
    expect(easy.attributes('aria-pressed')).toBe('true')
    expect(handwriting.attributes('aria-pressed')).toBe('false')
    expect(JSON.parse(localStorage.getItem('organizeme-ui')).easyRead).toBe(true)

    await handwriting.trigger('click')
    expect(wrapper.find('.layout').classes()).not.toContain('easy')
  })

  it('remembers the active tool for the next visit', async () => {
    const wrapper = await mountApp()
    await wrapper.findAll('.tab:not(.tab-tools)')[3].trigger('click')
    expect(JSON.parse(localStorage.getItem('organizeme-ui')).tool).toBe('code')

    wrapper.unmount()
    const next = await mountApp()
    expect(next.find('.book').attributes('data-tool')).toBe('code')
  })

  it('ignores a saved tool that does not exist', async () => {
    localStorage.setItem('organizeme-ui', JSON.stringify({ tool: 'removed-tool' }))
    const wrapper = await mountApp()
    expect(wrapper.find('.book').attributes('data-tool')).toBe('notebook')
  })

  it('works when the browser blocks local storage', async () => {
    // Private windows and strict privacy settings make every read and write throw
    const blocked = () => { throw new DOMException('blocked', 'SecurityError') }
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked)

    const wrapper = await mountApp()
    await wrapper.findAll('.tab:not(.tab-tools)')[2].trigger('click')
    await wrapper.find('.switch input').setValue(true)

    expect(wrapper.find('.book').attributes('data-tool')).toBe('todo')
    expect(wrapper.find('.layout').classes()).toContain('dark')
    vi.restoreAllMocks()
  })

  it('survives broken saved settings', async () => {
    localStorage.setItem('organizeme-ui', '{not json')
    const wrapper = await mountApp()
    expect(wrapper.find('.book').attributes('data-tool')).toBe('notebook')
  })
})

describe('book size', () => {
  it('starts at the minimum size when the window has no room to measure', async () => {
    const wrapper = await mountApp()
    const style = wrapper.find('.book').attributes('style')
    expect(style).toContain('width: 760px')
    expect(style).toContain('height: 480px')
  })

  it('restores the saved size', async () => {
    localStorage.setItem('organizeme-ui', JSON.stringify({ w: 1200, h: 700 }))
    const wrapper = await mountApp()
    const style = wrapper.find('.book').attributes('style')
    expect(style).toContain('width: 1200px')
    expect(style).toContain('height: 700px')
  })

  it('has a resize handle with a hint', async () => {
    const wrapper = await mountApp()
    expect(wrapper.find('.grip').attributes('title')).toContain('Drag to resize')
  })

  it('fits the window again on a double click', async () => {
    localStorage.setItem('organizeme-ui', JSON.stringify({ w: 2000, h: 1500 }))
    const wrapper = await mountApp()
    await wrapper.find('.grip').trigger('dblclick')

    const style = wrapper.find('.book').attributes('style')
    expect(style).toContain('width: 760px')
    expect(style).toContain('height: 480px')
  })
})

describe('narrow screens', () => {
  beforeEach(() => stubMatchMedia(true))

  it('shows one page at a time with a switch between them', async () => {
    const wrapper = await mountApp()
    const pages = wrapper.findAll('.pg')

    expect(wrapper.find('.layout').classes()).toContain('narrow')
    expect(wrapper.find('.page-switch').exists()).toBe(true)
    expect(pages[0].isVisible()).toBe(true)
    expect(pages[1].isVisible()).toBe(false)
  })

  it('names the pages after the current tool', async () => {
    const wrapper = await mountApp()
    expect(wrapper.findAll('.page-switch button').map(b => b.text())).toEqual(['Write', 'Entries'])
  })

  it('switches to the list page', async () => {
    const wrapper = await mountApp()
    await wrapper.findAll('.page-switch button')[1].trigger('click')

    const pages = wrapper.findAll('.pg')
    expect(pages[0].isVisible()).toBe(false)
    expect(pages[1].isVisible()).toBe(true)
    expect(wrapper.findAll('.page-switch button')[1].attributes('aria-pressed')).toBe('true')
  })

  it('goes back to the writing page when the tool changes', async () => {
    const wrapper = await mountApp()
    await wrapper.findAll('.page-switch button')[1].trigger('click')
    await wrapper.findAll('.tab:not(.tab-tools)')[1].trigger('click')

    expect(wrapper.findAll('.pg')[0].isVisible()).toBe(true)
  })

  it('has no resize handle, because the book fills the screen', async () => {
    const wrapper = await mountApp()
    expect(wrapper.find('.grip').exists()).toBe(false)
    // Only the tool colour is set inline; the size is left to the screen
    expect(wrapper.find('.book').attributes('style')).not.toMatch(/width|height/)
  })

  it('has no tooltips, because the tabs carry labels', async () => {
    const wrapper = await mountApp()
    expect(wrapper.findAll('.tab:not(.tab-tools) .tab-label')).toHaveLength(4)
  })

  it('reacts when the window is resized across the breakpoint', async () => {
    const mql = stubMatchMedia(false)
    const wrapper = await mountApp()
    expect(wrapper.find('.page-switch').exists()).toBe(false)

    mql.change(true)
    await flushPromises()
    expect(wrapper.find('.page-switch').exists()).toBe(true)

    mql.change(false)
    await flushPromises()
    expect(wrapper.find('.page-switch').exists()).toBe(false)
  })
})

describe('chosen tools', () => {
  const chosen = (tools) => ({ tools: { order: ['notebook', 'drawing', 'todo', 'code'], seen: [], welcomed: true, ...tools } })

  it('shows all four tools for a diary that has all of them', async () => {
    const wrapper = await mountApp()
    expect(wrapper.findAll('.tab:not(.tab-tools)').map(t => t.attributes('aria-label'))).toEqual(['Notebook', 'Drawing', 'Todos', 'Code'])
  })

  it('shows only the chosen tools, in the saved order', async () => {
    settingsService.getSettings.mockResolvedValue(chosen({
      order: ['code', 'todo', 'notebook', 'drawing'], enabled: ['todo', 'code']
    }))
    const wrapper = await mountApp()

    expect(wrapper.findAll('.tab:not(.tab-tools)').map(t => t.attributes('aria-label'))).toEqual(['Code', 'Todos'])
  })

  it('never asks the server for the data of a hidden tool', async () => {
    settingsService.getSettings.mockResolvedValue(chosen({ enabled: ['todo', 'code'] }))
    await mountApp()

    expect(todos.getTodos).toHaveBeenCalledTimes(1)
    expect(snippets.getSnippets).toHaveBeenCalledTimes(1)
    expect(entries.getEntries).not.toHaveBeenCalled()
    expect(drawings.getDrawings).not.toHaveBeenCalled()
  })

  it('loads the settings before it loads any data', async () => {
    const order = []
    settingsService.getSettings.mockImplementation(async () => { order.push('settings'); return {} })
    entries.getEntries.mockImplementation(async () => { order.push('entries'); return [] })
    await mountApp()

    expect(order[0]).toBe('settings')
  })

  it('opens the first chosen tool when the saved one is hidden', async () => {
    localStorage.setItem('organizeme-ui', JSON.stringify({ tool: 'drawing' }))
    settingsService.getSettings.mockResolvedValue(chosen({ enabled: ['todo', 'code'] }))
    const wrapper = await mountApp()

    expect(wrapper.find('.book').attributes('data-tool')).toBe('todo')
  })

  it('keeps the shortcut digit of a tool, whatever its place among the tabs', async () => {
    settingsService.getSettings.mockResolvedValue(chosen({ enabled: ['todo', 'code'] }))
    const wrapper = await mountApp()

    press('Digit4')
    await flushPromises()
    expect(wrapper.find('.book').attributes('data-tool')).toBe('code')
    expect(wrapper.find('.tab[aria-label="Code"]').attributes('aria-keyshortcuts')).toBe('Alt+4')
  })

  it('ignores the shortcut of a hidden tool', async () => {
    settingsService.getSettings.mockResolvedValue(chosen({ enabled: ['todo', 'code'] }))
    const wrapper = await mountApp()
    const before = wrapper.find('.book').attributes('data-tool')

    press('Digit1')
    press('Digit2')
    await flushPromises()
    expect(wrapper.find('.book').attributes('data-tool')).toBe(before)
  })

  it('ignores tools the app does not know', async () => {
    settingsService.getSettings.mockResolvedValue(chosen({
      order: ['ghost', 'notebook', 'todo'], enabled: ['ghost', 'todo']
    }))
    const wrapper = await mountApp()

    expect(wrapper.findAll('.tab:not(.tab-tools)').map(t => t.attributes('aria-label'))).toEqual(['Todos'])
  })

  it('shows a tool, and loads its data once, when it is switched on later', async () => {
    settingsService.getSettings.mockResolvedValue(chosen({ enabled: ['notebook'] }))
    const wrapper = await mountApp()
    expect(drawings.getDrawings).not.toHaveBeenCalled()

    useSettingsStore(wrapper.pinia).toggle('drawing')
    await flushPromises()

    expect(wrapper.findAll('.tab:not(.tab-tools)').map(t => t.attributes('aria-label'))).toEqual(['Notebook', 'Drawing'])
    expect(drawings.getDrawings).toHaveBeenCalledTimes(1)

    useSettingsStore(wrapper.pinia).toggle('drawing')
    useSettingsStore(wrapper.pinia).toggle('drawing')
    await flushPromises()
    expect(drawings.getDrawings, 'a tool that was loaded before is not loaded again').toHaveBeenCalledTimes(1)
  })

  it('hands over to the first remaining tool when the open one is hidden', async () => {
    const wrapper = await mountApp()
    await wrapper.findAll('.tab:not(.tab-tools)')[2].trigger('click')
    expect(wrapper.find('.book').attributes('data-tool')).toBe('todo')

    useSettingsStore(wrapper.pinia).toggle('todo')
    await flushPromises()

    expect(wrapper.find('.book').attributes('data-tool')).toBe('notebook')
    expect(wrapper.find('.tab[aria-label="Todos"]').exists()).toBe(false)
  })

  it('saves a change of the tools', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const wrapper = await mountApp()

    useSettingsStore(wrapper.pinia).toggle('code')
    await vi.advanceTimersByTimeAsync(500)

    expect(settingsService.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ enabled: ['notebook', 'drawing', 'todo'] }))
    vi.useRealTimers()
  })

  it('shows the tabs of the last known settings while the server cannot be reached', async () => {
    localStorage.setItem('organizeme-tools', JSON.stringify({ order: ['todo', 'code', 'notebook', 'drawing'], enabled: ['todo', 'code'], seen: [], welcomed: true }))
    settingsService.getSettings.mockRejectedValue(new TypeError('Failed to fetch'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const wrapper = await mountApp()

    expect(wrapper.find('.load-error').exists()).toBe(true)
    expect(wrapper.findAll('.tab:not(.tab-tools)').map(t => t.attributes('aria-label'))).toEqual(['Todos', 'Code'])
    expect(entries.getEntries).not.toHaveBeenCalled()
  })

  it('tries the settings again together with the data', async () => {
    settingsService.getSettings.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const wrapper = await mountApp()
    expect(wrapper.find('.load-error').exists()).toBe(true)

    await wrapper.find('.load-error button').trigger('click')
    await flushPromises()

    expect(wrapper.find('.load-error').exists()).toBe(false)
    expect(entries.getEntries).toHaveBeenCalledTimes(1)
  })
})

describe('tools dialog', () => {
  it('has a Tools tab at the end of the tab column that opens the dialog', async () => {
    const wrapper = await mountApp()
    const tab = wrapper.find('.tab-tools')
    expect(tab.attributes('aria-label')).toBe('Choose tools')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)

    await tab.trigger('click')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(true)
  })

  it('closes with Done and gives the focus back to the Tools tab', async () => {
    const wrapper = await mountApp()
    wrapper.find('.tab-tools').element.focus()
    await wrapper.find('.tab-tools').trigger('click')
    await flushPromises()

    await wrapper.find('.btn-done').trigger('click')
    await flushPromises()

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(document.activeElement).toBe(wrapper.find('.tab-tools').element)
  })

  it('does not switch tools with Alt+digit while the dialog is open', async () => {
    const wrapper = await mountApp()
    await wrapper.find('.tab-tools').trigger('click')
    press('Digit3')
    await flushPromises()
    expect(wrapper.find('.book').attributes('data-tool')).toBe('notebook')
  })

  it('shows a tab for a tool as soon as it is switched on in the dialog', async () => {
    settingsService.getSettings.mockResolvedValue({ tools: { order: ['notebook', 'drawing', 'todo', 'code'], enabled: ['notebook'], seen: [], welcomed: true } })
    const wrapper = await mountApp()
    await wrapper.find('.tab-tools').trigger('click')
    await wrapper.find('[data-tool="todo"] input').trigger('change')
    await flushPromises()

    expect(wrapper.findAll('.tab:not(.tab-tools)').map(t => t.attributes('aria-label'))).toEqual(['Notebook', 'Todos'])
  })

  it('marks the Tools tab while a tool has not been looked at, and clears it once the dialog was open', async () => {
    settingsService.getSettings.mockResolvedValue({ tools: { order: ['notebook', 'drawing', 'todo', 'code'], enabled: ['notebook'], seen: ['notebook'], welcomed: true } })
    const wrapper = await mountApp()
    expect(wrapper.find('.tab-dot').exists()).toBe(true)

    await wrapper.find('.tab-tools').trigger('click')
    await wrapper.find('.btn-done').trigger('click')
    await flushPromises()
    expect(wrapper.find('.tab-dot').exists()).toBe(false)
  })

  it('has no dot for a diary that has seen every tool', async () => {
    const wrapper = await mountApp()
    expect(wrapper.find('.tab-dot').exists()).toBe(false)
  })
})

describe('welcome page', () => {
  const newDiary = () => settingsService.getSettings.mockResolvedValue({})

  it('shows for a diary without settings, with no tabs', async () => {
    newDiary()
    const wrapper = await mountApp()

    expect(wrapper.find('#welcome-title').text()).toBe('Welcome')
    expect(wrapper.find('.tabs').exists()).toBe(false)
    expect(wrapper.find('.page-switch').exists()).toBe(false)
  })

  it('never shows for a diary that was welcomed', async () => {
    const wrapper = await mountApp()
    expect(wrapper.find('#welcome-title').exists()).toBe(false)
    expect(wrapper.find('.tabs').exists()).toBe(true)
  })

  it('does not flash while the settings are still loading', async () => {
    settingsService.getSettings.mockReturnValue(new Promise(() => {}))
    const wrapper = await mountApp()
    expect(wrapper.find('#welcome-title').exists()).toBe(false)
  })

  it('does not show while the server cannot be reached', async () => {
    settingsService.getSettings.mockRejectedValue(new TypeError('Failed to fetch'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const wrapper = await mountApp()
    expect(wrapper.find('.load-error').exists()).toBe(true)
    expect(wrapper.find('#welcome-title').exists()).toBe(false)
  })

  it('starts the diary with the chosen tools, opens the first one and saves the choice', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    newDiary()
    const wrapper = await mountApp()

    await wrapper.find('.btn-start').trigger('click')
    await flushPromises()

    expect(wrapper.find('#welcome-title').exists()).toBe(false)
    expect(wrapper.findAll('.tab:not(.tab-tools)').map(t => t.attributes('aria-label'))).toEqual(['Notebook', 'Todos'])
    expect(wrapper.find('.book').attributes('data-tool')).toBe('notebook')

    await vi.advanceTimersByTimeAsync(500)
    expect(settingsService.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ welcomed: true, enabled: ['notebook', 'todo'] }))
    vi.useRealTimers()
  })

  it('is not shown again once the welcome has been completed', async () => {
    newDiary()
    const wrapper = await mountApp()
    await wrapper.find('.btn-start').trigger('click')
    await flushPromises()
    expect(useSettingsStore(wrapper.pinia).welcomed).toBe(true)
  })

  it('opens the first chosen tool, even when it is not the one used last', async () => {
    newDiary()
    localStorage.setItem('organizeme-ui', JSON.stringify({ tool: 'code' }))
    const wrapper = await mountApp()
    await wrapper.findAll('.starter').find(b => b.text().includes('Developer')).trigger('click')
    await wrapper.find('.btn-start').trigger('click')
    await flushPromises()

    expect(wrapper.find('.book').attributes('data-tool')).toBe('notebook')
  })
})

describe('quick add and search', () => {
  const quick = (wrapper) => wrapper.find('[aria-label="Quick add"]')
  const search = (wrapper) => wrapper.find('[aria-label="Search all tools"]')

  it('has both buttons in the header of the left page, with their shortcuts', async () => {
    const wrapper = await mountApp()
    expect(quick(wrapper).attributes('aria-keyshortcuts')).toBe('Alt+Q')
    expect(search(wrapper).attributes('aria-keyshortcuts')).toBe('Alt+S')
    expect(wrapper.find('.pg-head').element.contains(quick(wrapper).element)).toBe(true)
  })

  it('opens quick add with its button and with Alt+Q, and closes it again', async () => {
    const wrapper = await mountApp()
    await quick(wrapper).trigger('click')
    expect(wrapper.find('.qa-panel').exists()).toBe(true)
    await wrapper.find('.qa-close').trigger('click')
    expect(wrapper.find('.qa-panel').exists()).toBe(false)

    press('KeyQ')
    await flushPromises()
    expect(wrapper.find('.qa-panel').exists()).toBe(true)
  })

  it('opens the search with its button and with Alt+S', async () => {
    const wrapper = await mountApp()
    await search(wrapper).trigger('click')
    expect(wrapper.find('.sd-panel').exists()).toBe(true)
    await wrapper.find('.sd-close').trigger('click')
    press('KeyS')
    await flushPromises()
    expect(wrapper.find('.sd-panel').exists()).toBe(true)
  })

  it('leaves the other shortcuts alone while one of the dialogs is open', async () => {
    const wrapper = await mountApp()
    await search(wrapper).trigger('click')
    press('Digit3')
    press('KeyQ')
    await flushPromises()
    expect(wrapper.find('.book').attributes('data-tool')).toBe('notebook')
    expect(wrapper.find('.qa-panel').exists()).toBe(false)
  })

  it('hides quick add when no shown tool can take an item, but keeps the search', async () => {
    settingsService.getSettings.mockResolvedValue({
      tools: { order: ['notebook', 'drawing', 'todo', 'code', 'calendar'], enabled: ['drawing', 'code'], seen: ['notebook', 'drawing', 'todo', 'code', 'calendar'], welcomed: true }
    })
    const wrapper = await mountApp()
    expect(quick(wrapper).exists()).toBe(false)
    expect(search(wrapper).exists()).toBe(true)
    press('KeyQ')
    await flushPromises()
    expect(wrapper.find('.qa-panel').exists()).toBe(false)
  })

  it('does not show them on the welcome page', async () => {
    settingsService.getSettings.mockResolvedValue({})
    const wrapper = await mountApp()
    expect(search(wrapper).exists()).toBe(false)
    press('KeyS')
    await flushPromises()
    expect(wrapper.find('.sd-panel').exists()).toBe(false)
  })

  it('adds a todo from the notebook without leaving it', async () => {
    todos.createTodo.mockImplementation(async (b) => ({ id: 'n', done: 0, ...b }))
    const wrapper = await mountApp()
    await quick(wrapper).trigger('click')
    await wrapper.findAll('.qa-kind input')[1].setValue(true)
    await wrapper.find('.qa-title').setValue('Water the plants')
    await wrapper.find('.qa-panel form').trigger('submit')
    await flushPromises()

    expect(todos.createTodo).toHaveBeenCalledWith({ title: 'Water the plants' })
    expect(wrapper.find('.book').attributes('data-tool')).toBe('notebook')
  })

  it('opens a search result in its own tool, on the writing page, and closes the search', async () => {
    const wrapper = await mountApp()
    await search(wrapper).trigger('click')
    await wrapper.find('.sd-input').setValue('fib')
    await wrapper.find('.sd-result').trigger('click')
    await flushPromises()

    expect(wrapper.find('.book').attributes('data-tool')).toBe('code')
    expect(wrapper.find('.sd-panel').exists()).toBe(false)
  })
})

describe('keyboard shortcut help', () => {
  const key = (init, target = document) =>
    target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }))
  const help = (wrapper) => wrapper.find('[aria-label="Keyboard shortcuts"]')

  it('shows the shortcut in the tooltip of quick add and search, and has a help button', async () => {
    const wrapper = await mountApp()
    expect(wrapper.find('[aria-label="Quick add"]').attributes('title')).toBe('Quick add (Alt+Q)')
    expect(wrapper.find('[aria-label="Search all tools"]').attributes('title')).toBe('Search all tools (Alt+S)')
    expect(help(wrapper).attributes('title')).toBe('Keyboard shortcuts (?)')
  })

  it('opens the list with the help button and with the question mark, and closes it again', async () => {
    const wrapper = await mountApp()
    await help(wrapper).trigger('click')
    expect(wrapper.find('.kd-panel').exists()).toBe(true)
    await wrapper.find('.kd-close').trigger('click')
    expect(wrapper.find('.kd-panel').exists()).toBe(false)

    key({ key: '?', shiftKey: true })
    await flushPromises()
    expect(wrapper.find('.kd-panel').exists()).toBe(true)
  })

  it('does not take the question mark away from a text field', async () => {
    const wrapper = await mountApp()
    const input = document.createElement('input')
    document.body.appendChild(input)
    input.focus()
    key({ key: '?', shiftKey: true }, input)
    await flushPromises()
    expect(wrapper.find('.kd-panel').exists()).toBe(false)
    input.remove()
  })

  it('ignores the question mark with Ctrl, Alt or Meta, and while another dialog is open', async () => {
    const wrapper = await mountApp()
    key({ key: '?', ctrlKey: true })
    key({ key: '?', altKey: true })
    key({ key: '?', metaKey: true })
    await flushPromises()
    expect(wrapper.find('.kd-panel').exists()).toBe(false)

    await wrapper.find('[aria-label="Search all tools"]').trigger('click')
    key({ key: '?', shiftKey: true })
    await flushPromises()
    expect(wrapper.find('.kd-panel').exists()).toBe(false)
  })

  it('keeps the other shortcuts off while the list is open', async () => {
    const wrapper = await mountApp()
    await help(wrapper).trigger('click')
    press('Digit3')
    press('KeyQ')
    await flushPromises()
    expect(wrapper.find('.book').attributes('data-tool')).toBe('notebook')
    expect(wrapper.find('.qa-panel').exists()).toBe(false)
  })
})
