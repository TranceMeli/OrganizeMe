import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('@/services/settingsService', () => ({ getSettings: vi.fn(), saveSettings: vi.fn() }))
vi.mock('@/modules/todo/services/todoService', () => ({ getTodos: vi.fn(), createTodo: vi.fn(), updateTodo: vi.fn(), deleteTodo: vi.fn() }))
vi.mock('@/modules/entries/services/entryService', () => ({ getEntries: vi.fn(), createEntry: vi.fn(), updateEntry: vi.fn(), deleteEntry: vi.fn() }))
vi.mock('@/modules/calendar/services/calendarService', () => ({ getEvents: vi.fn(), createEvent: vi.fn(), updateEvent: vi.fn(), deleteEvent: vi.fn() }))

import * as settingsService from '@/services/settingsService'
import * as todos from '@/modules/todo/services/todoService'
import * as entries from '@/modules/entries/services/entryService'
import * as events from '@/modules/calendar/services/calendarService'
import QuickAddDialog from '@/components/QuickAddDialog.vue'
import SearchDialog from '@/components/SearchDialog.vue'
import { useSettingsStore } from '@/stores/settingsStore'
import { useTodoStore } from '@/modules/todo/stores/todoStore'
import { useEntryStore } from '@/modules/entries/stores/entryStore'
import { useCalendarStore } from '@/modules/calendar/stores/calendarStore'
import { useCodeStore } from '@/modules/code/stores/codeStore'

const ALL = ['notebook', 'drawing', 'todo', 'code', 'calendar']
let wrapper

async function setup(enabled = ALL) {
  setActivePinia(createPinia())
  settingsService.saveSettings.mockResolvedValue()
  settingsService.getSettings.mockResolvedValue({ tools: { order: ALL, enabled, seen: ALL, welcomed: true } })
  await useSettingsStore().load()
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  vi.setSystemTime(new Date(2026, 11, 11, 12, 0))
  todos.createTodo.mockImplementation(async (b) => ({ id: 't1', done: 0, due: null, ...b }))
  entries.createEntry.mockImplementation(async (b) => ({ id: 'e1', ...b }))
  events.createEvent.mockImplementation(async (b) => ({ id: 'v1', end_time: null, note: '', ...b }))
})
afterEach(() => { wrapper?.unmount(); vi.useRealTimers() })

const mountQuick = (accent = 'notebook') => (wrapper = mount(QuickAddDialog, { attachTo: document.body, props: { accent } }))
const mountSearch = () => (wrapper = mount(SearchDialog, { attachTo: document.body, props: { accent: 'notebook' } }))

describe('QuickAddDialog', () => {
  it('is a labelled modal dialog offering note, todo and event', async () => {
    await setup()
    mountQuick()
    expect(wrapper.find('[role="dialog"]').attributes('aria-modal')).toBe('true')
    expect(wrapper.findAll('.qa-kind').map(k => k.text())).toEqual(['Note', 'Todo', 'Event'])
  })

  it('starts on the kind of the tool the user is in', async () => {
    await setup()
    mountQuick('todo')
    expect(wrapper.find('.qa-kind.on').text()).toBe('Todo')
    wrapper.unmount()
    mountQuick('drawing') // no quick add there, so the first kind is used
    expect(wrapper.find('.qa-kind.on').text()).toBe('Note')
  })

  it('offers only the tools that are shown', async () => {
    await setup(['todo', 'code'])
    mountQuick()
    expect(wrapper.findAll('.qa-kind').map(k => k.text())).toEqual(['Todo'])
  })

  it('explains itself when no shown tool can take a quick item', async () => {
    await setup(['code', 'drawing'])
    mountQuick()
    expect(wrapper.text()).toContain('None of your tools takes a quick item')
    expect(wrapper.find('form').exists()).toBe(false)
  })

  it('shows the fields of the chosen kind', async () => {
    await setup()
    mountQuick('notebook')
    expect(wrapper.find('.qa-text').exists()).toBe(true)
    expect(wrapper.find('.qa-date').exists()).toBe(false)
    await wrapper.findAll('.qa-kind input')[1].setValue(true)
    expect(wrapper.find('.qa-text').exists()).toBe(false)
    expect(wrapper.find('.qa-date').exists()).toBe(true)
    await wrapper.findAll('.qa-kind input')[2].setValue(true)
    expect(wrapper.find('.qa-time').exists()).toBe(true)
  })

  it('adds a todo with a due date to the todo store and says so', async () => {
    await setup()
    mountQuick('todo')
    await wrapper.find('.qa-title').setValue('Pay rent')
    await wrapper.find('.qa-date').setValue('2026-12-31')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(todos.createTodo).toHaveBeenCalledWith({ title: 'Pay rent', due: '2026-12-31' })
    expect(useTodoStore().todos[0].title).toBe('Pay rent')
    expect(wrapper.find('.qa-status').text()).toBe('Added to Todos')
    expect(wrapper.find('.qa-title').element.value).toBe('')
    expect(document.activeElement).toBe(wrapper.find('.qa-title').element)
  })

  it('adds a note with its text, without opening it', async () => {
    await setup()
    const store = useEntryStore()
    store.entries = [{ id: 'old', title: 'Old', content: '<p>x</p>' }]
    store.activeId = 'old'
    mountQuick('notebook')
    await wrapper.find('.qa-title').setValue('Idea')
    await wrapper.find('.qa-text').setValue('First line\nSecond <b>line</b>')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(entries.createEntry).toHaveBeenCalledWith({ title: 'Idea', content: '<p>First line</p><p>Second &lt;b&gt;line&lt;/b&gt;</p>', mode: 'richtext' })
    expect(store.entries[0].title).toBe('Idea')
    expect(store.activeId).toBe('old')
  })

  it('adds an event on the chosen day with a time, and on the selected day without a day', async () => {
    await setup()
    mountQuick('calendar')
    await wrapper.find('.qa-title').setValue('Dentist')
    await wrapper.find('.qa-date').setValue('2026-12-15')
    await wrapper.find('.qa-time').setValue('09:30')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(events.createEvent).toHaveBeenLastCalledWith(expect.objectContaining({ title: 'Dentist', date: '2026-12-15', time: '09:30' }))

    await wrapper.find('.qa-title').setValue('Later')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(events.createEvent).toHaveBeenLastCalledWith(expect.objectContaining({ title: 'Later', date: useCalendarStore().selected, time: null }))
  })

  it('does not add anything without a title, says why and keeps the focus there', async () => {
    await setup()
    mountQuick('todo')
    await wrapper.find('.qa-title').setValue('   ')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(todos.createTodo).not.toHaveBeenCalled()
    expect(wrapper.find('.qa-status').text()).toBe('Enter a title')
    expect(wrapper.find('.qa-title').attributes('aria-invalid')).toBe('true')
  })

  it('says so when saving fails, and keeps what was typed', async () => {
    await setup()
    todos.createTodo.mockRejectedValue(new Error('down'))
    mountQuick('todo')
    await wrapper.find('.qa-title').setValue('Keep me')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('.qa-status').text()).toContain('Could not save')
    expect(wrapper.find('.qa-title').element.value).toBe('Keep me')
  })

  it('closes with Escape and with Done', async () => {
    await setup()
    mountQuick()
    await wrapper.find('.qa-close').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(wrapper.emitted('close')).toHaveLength(2)
  })

  it('labels every field', async () => {
    await setup()
    mountQuick('calendar')
    for (const input of wrapper.findAll('input:not([type="radio"]), textarea')) {
      expect(input.element.closest('label')?.textContent.trim(), input.html()).toBeTruthy()
    }
  })
})

describe('SearchDialog', () => {
  async function filled() {
    await setup()
    useEntryStore().entries = [{ id: 'e1', title: 'Shopping list', content: '<p>Bread, milk and coffee</p>' }, { id: 'e2', title: 'Ideas', content: '<p>Nothing</p>' }]
    useTodoStore().todos = [{ id: 't1', title: 'Buy milk', done: 0, due: '2026-12-12' }, { id: 't2', title: 'Call mum', done: 1, due: null }]
    useCalendarStore().events = [{ id: 'v1', title: 'Dentist', date: '2026-12-15', time: '09:00', end_time: null, note: 'Ask about milk teeth' }]
    useCodeStore().snippets = [{ id: 'c1', title: 'Fib', code: 'function fib() {}', language: 'javascript' }]
  }

  it('lists nothing before something is typed', async () => {
    await filled()
    mountSearch()
    expect(wrapper.findAll('.sd-result')).toHaveLength(0)
    expect(wrapper.find('.sd-summary').text()).toBe('')
  })

  it('finds a word in notes, todos and events, grouped by tool, and counts the results', async () => {
    await filled()
    mountSearch()
    await wrapper.find('.sd-input').setValue('milk')
    expect(wrapper.findAll('.sd-group').map(g => g.find('.sd-tool').text())).toEqual(['Notebook', 'Todos', 'Calendar'])
    expect(wrapper.find('.sd-summary').text()).toBe('3 results')
    expect(wrapper.find('.sd-group').text()).toContain('Shopping list')
    expect(wrapper.find('.sd-group').text()).toContain('milk')
  })

  it('searches code and the text of the todo details', async () => {
    await filled()
    mountSearch()
    await wrapper.find('.sd-input').setValue('fib')
    expect(wrapper.findAll('.sd-result')).toHaveLength(1)
    await wrapper.find('.sd-input').setValue('buy')
    expect(wrapper.find('.sd-detail').text()).toBe('Open, due Dec 12')
  })

  it('says so when nothing matches', async () => {
    await filled()
    mountSearch()
    await wrapper.find('.sd-input').setValue('zzz')
    expect(wrapper.find('.sd-summary').text()).toBe('No results')
  })

  it('leaves out the tools that are hidden', async () => {
    await filled()
    await setup(['todo'])
    useTodoStore().todos = [{ id: 't1', title: 'Buy milk', done: 0, due: null }]
    useEntryStore().entries = [{ id: 'e1', title: 'Milk note', content: '' }]
    mountSearch()
    await wrapper.find('.sd-input').setValue('milk')
    expect(wrapper.findAll('.sd-group').map(g => g.find('.sd-tool').text())).toEqual(['Todos'])
  })

  it('shows six results per tool and how many more there are', async () => {
    await setup()
    useTodoStore().todos = Array.from({ length: 9 }, (_, i) => ({ id: `t${i}`, title: `Task ${i}`, done: 0, due: null }))
    mountSearch()
    await wrapper.find('.sd-input').setValue('task')
    expect(wrapper.findAll('.sd-result')).toHaveLength(6)
    expect(wrapper.text()).toContain('and 3 more in Todos')
    expect(wrapper.find('.sd-summary').text()).toBe('9 results')
  })

  it('opens a result in its tool: selects the page, the day, and resets the todo filter', async () => {
    await filled()
    useTodoStore().setFilter('overdue')
    mountSearch()
    await wrapper.find('.sd-input').setValue('milk')
    const results = wrapper.findAll('.sd-result')

    await results[0].trigger('click')
    expect(useEntryStore().activeId).toBe('e1')
    expect(wrapper.emitted('open').at(-1)).toEqual(['notebook'])

    await results[1].trigger('click')
    expect(useTodoStore().filter).toBe('all')
    expect(wrapper.emitted('open').at(-1)).toEqual(['todo'])

    await results[2].trigger('click')
    expect(useCalendarStore().selected).toBe('2026-12-15')
    expect(wrapper.emitted('open').at(-1)).toEqual(['calendar'])
  })

  it('does not break on text that looks like a pattern or like HTML', async () => {
    await filled()
    mountSearch()
    await wrapper.find('.sd-input').setValue('<img src=x onerror=alert(1)>')
    expect(wrapper.find('.sd-summary').text()).toBe('No results')
    await wrapper.find('.sd-input').setValue('((')
    expect(wrapper.find('.sd-summary').text()).toBe('No results')
  })

  it('closes with the Close button', async () => {
    await filled()
    mountSearch()
    await wrapper.find('.sd-close').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})
