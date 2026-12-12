import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('@/modules/todo/services/todoService', () => ({
  getTodos: vi.fn(), createTodo: vi.fn(), updateTodo: vi.fn(), deleteTodo: vi.fn()
}))
vi.mock('@/composables/useDialog', () => ({ confirmDialog: vi.fn() }))

import * as service from '@/modules/todo/services/todoService'
import { useTodoStore } from '@/modules/todo/stores/todoStore'
import TodoEditor from '@/modules/todo/components/TodoEditor.vue'
import TodoPreview from '@/modules/todo/components/TodoPreview.vue'
import DueChip from '@/modules/todo/components/DueChip.vue'
import todo from '@/modules/todo'

let pinia
let store
let wrapper

const t = (id, due = null, done = 0) => ({ id, title: `Todo ${id}`, done, due })

function setup(todos) {
  pinia = createPinia()
  setActivePinia(pinia)
  store = useTodoStore()
  store.todos = todos
  store.loaded = true
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 11, 12, 0)) // December 11, 2026
  service.updateTodo.mockResolvedValue()
})
afterEach(() => { wrapper?.unmount(); vi.useRealTimers() })

describe('todo store with due dates', () => {
  const mixed = () => [t('none1'), t('later', '2026-12-20'), t('over', '2026-12-01'), t('today', '2026-12-11'), t('none2'), t('doneOver', '2026-11-01', 1)]

  it('sorts open todos by due day, and keeps the others in their order after them', () => {
    setup(mixed())
    expect(store.openTodos.map(x => x.id)).toEqual(['over', 'today', 'later', 'none1', 'none2'])
  })

  it('finds the overdue and the due-today todos, never a done one', () => {
    setup(mixed())
    expect(store.overdueTodos.map(x => x.id)).toEqual(['over'])
    expect(store.todayTodos.map(x => x.id)).toEqual(['today'])
  })

  it('shows what the filter says', () => {
    setup(mixed())
    expect(store.shownOpenTodos).toHaveLength(5)
    store.setFilter('overdue')
    expect(store.shownOpenTodos.map(x => x.id)).toEqual(['over'])
    store.setFilter('today')
    expect(store.shownOpenTodos.map(x => x.id)).toEqual(['today'])
  })

  it('sends the due day when a todo is created, and leaves it out without one', async () => {
    setup([])
    service.createTodo.mockImplementation(async (body) => ({ id: 'n', done: 0, due: null, ...body }))
    await store.createTodo('With date', '2026-12-24')
    await store.createTodo('Without')
    expect(service.createTodo).toHaveBeenNthCalledWith(1, { title: 'With date', due: '2026-12-24' })
    expect(service.createTodo).toHaveBeenNthCalledWith(2, { title: 'Without' })
  })

  it('sets and clears a due day and saves the whole todo', async () => {
    setup([t('a')])
    await store.setDue('a', '2026-12-30')
    expect(service.updateTodo).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'a', due: '2026-12-30' }))
    await store.setDue('a', '')
    expect(store.todos[0].due).toBeNull()
    expect(service.updateTodo).toHaveBeenLastCalledWith(expect.objectContaining({ due: null }))
  })

  it('ignores a todo that is gone', async () => {
    setup([])
    await store.setDue('missing', '2026-12-30')
    expect(service.updateTodo).not.toHaveBeenCalled()
  })

  it('counts the overdue ones in the page heading', () => {
    setup(mixed())
    expect(todo.headings(store).count).toBe('5 open, 1 overdue')
    store.todos = [t('a')]
    expect(todo.headings(store).count).toBe('1 open')
  })
})

describe('DueChip', () => {
  const chip = (due) => (wrapper = mount(DueChip, { props: { due } }))

  it('says overdue with the day, in words as well as in colour', () => {
    expect(chip('2026-12-09').text()).toBe('Overdue, Dec 9')
    expect(wrapper.attributes('data-status')).toBe('overdue')
    expect(wrapper.find('svg').attributes('aria-hidden')).toBe('true')
  })

  it('says today, and shows a later day as a date', () => {
    expect(chip('2026-12-11').text()).toBe('Today')
    wrapper.unmount()
    expect(chip('2026-12-14').text()).toBe('Dec 14')
  })

  it('shows nothing without a due day', () => {
    expect(chip(null).html()).toBe('<!--v-if-->')
  })
})

describe('TodoEditor with due dates', () => {
  const mountEditor = () => (wrapper = mount(TodoEditor, { global: { plugins: [pinia] } }))

  it('lists the open todos by due day with a chip for each todo that has one', () => {
    setup([t('none'), t('over', '2026-12-01'), t('today', '2026-12-11')])
    mountEditor()
    expect(wrapper.findAll('.todo-item:not(.done) .todo-title').map(i => i.element.value)).toEqual(['Todo over', 'Todo today', 'Todo none'])
    expect(wrapper.findAll('.todo-item:not(.done) .due-chip').map(c => c.attributes('data-status'))).toEqual(['overdue', 'today'])
  })

  it('has a date field for every open todo, named after it', () => {
    setup([t('a', '2026-12-30')])
    mountEditor()
    const field = wrapper.find('.todo-due')
    expect(field.attributes('aria-label')).toBe('Due date of Todo a')
    expect(field.element.value).toBe('2026-12-30')
  })

  it('saves a changed date, and an emptied one clears it', async () => {
    setup([t('a')])
    mountEditor()
    const field = wrapper.find('.todo-due')
    field.element.value = '2026-12-24'
    await field.trigger('change')
    expect(service.updateTodo).toHaveBeenLastCalledWith(expect.objectContaining({ due: '2026-12-24' }))
    field.element.value = ''
    await field.trigger('change')
    expect(service.updateTodo).toHaveBeenLastCalledWith(expect.objectContaining({ due: null }))
  })

  it('creates a todo with the date of the new-todo field and clears both fields', async () => {
    setup([])
    service.createTodo.mockImplementation(async (body) => ({ id: 'n', done: 0, ...body }))
    mountEditor()
    await wrapper.find('.new-input').setValue('Pay rent')
    await wrapper.find('.new-due').setValue('2026-12-31')
    await wrapper.find('.add-btn').trigger('click')
    await vi.waitFor(() => expect(wrapper.find('.new-due').element.value).toBe(''))
    expect(service.createTodo).toHaveBeenCalledWith({ title: 'Pay rent', due: '2026-12-31' })
    expect(wrapper.find('.new-input').element.value).toBe('')
  })

  it('filters the list, marks the chosen filter, and shows how many each filter has', async () => {
    setup([t('none'), t('over', '2026-12-01'), t('today', '2026-12-11')])
    mountEditor()
    const buttons = wrapper.findAll('.filter')
    expect(buttons.map(b => b.text())).toEqual(['All 3', 'Today 1', 'Overdue 1'])
    expect(buttons[0].attributes('aria-pressed')).toBe('true')

    await buttons[2].trigger('click')
    expect(buttons[2].attributes('aria-pressed')).toBe('true')
    expect(wrapper.findAll('.todo-item:not(.done)')).toHaveLength(1)
    await buttons[1].trigger('click')
    expect(wrapper.find('.todo-item:not(.done) .todo-title').element.value).toBe('Todo today')
  })

  it('says what is missing for each filter', async () => {
    setup([t('none')])
    mountEditor()
    await wrapper.findAll('.filter')[2].trigger('click')
    expect(wrapper.text()).toContain('Nothing overdue')
    await wrapper.findAll('.filter')[1].trigger('click')
    expect(wrapper.text()).toContain('Nothing due today')
  })

  it('counts only open todos, and shows a zero where nothing matches', () => {
    setup([t('none'), { ...t('done', '2026-12-01'), done: 1 }])
    mountEditor()
    expect(wrapper.findAll('.filter').map(b => b.text())).toEqual(['All 1', 'Today 0', 'Overdue 0'])
    expect(wrapper.find('.filter-overdue').exists()).toBe(false)
  })

  it('explains the order once a todo has a due date, and not before', () => {
    setup([t('none')])
    mountEditor()
    expect(wrapper.find('.sort-hint').exists()).toBe(false)
    wrapper.unmount()

    setup([t('none'), t('dated', '2026-12-20')])
    mountEditor()
    expect(wrapper.find('.sort-hint').text()).toBe('Sorted by due date, todos without a date come last.')
  })

  it('still lists done todos without a date field', () => {
    setup([t('d', '2026-12-01', 1)])
    mountEditor()
    expect(wrapper.find('.todo-item.done .todo-due').exists()).toBe(false)
    expect(wrapper.find('.todo-item.done .due-chip').exists()).toBe(false)
  })
})

describe('TodoPreview with due dates', () => {
  it('shows the chip next to an open todo', () => {
    setup([t('over', '2026-12-01')])
    wrapper = mount(TodoPreview, { global: { plugins: [pinia] } })
    expect(wrapper.find('.preview-item .due-chip').text()).toContain('Overdue')
  })
})
