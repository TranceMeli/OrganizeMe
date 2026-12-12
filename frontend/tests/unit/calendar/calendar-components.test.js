import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import CalendarWeek from '@/modules/calendar/components/CalendarWeek.vue'
import CalendarList from '@/modules/calendar/components/CalendarList.vue'

vi.mock('@/modules/calendar/services/calendarService', () => ({
  getEvents: vi.fn(),
  createEvent: vi.fn(),
  updateEvent: vi.fn(),
  deleteEvent: vi.fn()
}))
vi.mock('@/composables/useDialog', () => ({ confirmDialog: vi.fn() }))

import * as service from '@/modules/calendar/services/calendarService'
import { confirmDialog } from '@/composables/useDialog'
import { useCalendarStore } from '@/modules/calendar/stores/calendarStore'
import CalendarEditor from '@/modules/calendar/components/CalendarEditor.vue'
import CalendarAgenda from '@/modules/calendar/components/CalendarAgenda.vue'
import calendar from '@/modules/calendar'
import { sortEvents } from '@/utils/dates'

let pinia
let store
let wrapper

const ev = (id, date, time = null, title = id) => ({ id, title, date, time, note: '' })

function setup(events = []) {
  pinia = createPinia()
  setActivePinia(pinia)
  store = useCalendarStore()
  store.events = sortEvents(events) // the store always keeps its events sorted
  store.loaded = true
}
const mountEditor = () => (wrapper = mount(CalendarEditor, { attachTo: document.body, global: { plugins: [pinia] } }))
const mountAgenda = () => (wrapper = mount(CalendarAgenda, { global: { plugins: [pinia] } }))
const day = (iso) => wrapper.find(`[data-day="${iso}"]`)

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 11, 12, 0)) // Friday, December 11, 2026
  service.updateEvent.mockResolvedValue()
  service.deleteEvent.mockResolvedValue()
})
afterEach(() => { wrapper?.unmount(); vi.useRealTimers() })

describe('CalendarEditor: the month grid', () => {
  it('is a grid named after the month, with Monday first', () => {
    setup()
    mountEditor()
    expect(wrapper.find('[role="grid"]').attributes('aria-label')).toBe('December 2026')
    const heads = wrapper.findAll('[role="columnheader"]')
    expect(heads.map(h => h.attributes('aria-label'))[0]).toBe('Monday')
    expect(heads.map(h => h.text())).toEqual(['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'])
  })

  it('shows every week as a row of seven days', () => {
    setup()
    mountEditor()
    const rows = wrapper.findAll('[role="row"]').slice(1)
    expect(rows.length).toBeGreaterThanOrEqual(4)
    for (const row of rows) expect(row.findAll('[role="gridcell"]')).toHaveLength(7)
  })

  it('names each day for a screen reader, with the number of events', () => {
    setup([ev('a', '2026-12-11'), ev('b', '2026-12-11'), ev('c', '2026-12-12')])
    mountEditor()
    expect(day('2026-12-11').attributes('aria-label')).toBe('Friday, December 11, 2 events')
    expect(day('2026-12-12').attributes('aria-label')).toBe('Saturday, December 12, 1 event')
    expect(day('2026-12-13').attributes('aria-label')).toBe('Sunday, December 13')
  })

  it('marks today, the selected day, and days with events', () => {
    setup([ev('a', '2026-12-14')])
    mountEditor()
    expect(day('2026-12-11').attributes('aria-current')).toBe('date')
    expect(day('2026-12-12').attributes('aria-current')).toBeUndefined()
    expect(day('2026-12-11').classes()).toContain('selected')
    expect(day('2026-12-11').find('.dot').exists()).toBe(false)
    expect(day('2026-12-14').find('.dot').exists()).toBe(true)
    expect(day('2026-12-11').element.closest('[role="gridcell"]').getAttribute('aria-selected')).toBe('true')
  })

  it('selects a day on click and keeps only that day in the tab order', async () => {
    setup()
    mountEditor()
    await day('2026-12-15').trigger('click')
    expect(store.selected).toBe('2026-12-15')
    expect(day('2026-12-15').attributes('tabindex')).toBe('0')
    expect(wrapper.findAll('[data-day][tabindex="0"]')).toHaveLength(1)
  })

  it('shows days of the neighbouring months in a muted style, and they can be selected', async () => {
    setup()
    mountEditor()
    expect(day('2026-11-30').classes()).toContain('outside')
    await day('2026-11-30').trigger('click')
    expect(store.visible).toEqual({ year: 2026, month: 11 })
  })

  it('pages to the next and previous month, and back to today', async () => {
    setup()
    mountEditor()
    await wrapper.find('[aria-label="Next month"]').trigger('click')
    expect(wrapper.find('[role="grid"]').attributes('aria-label')).toBe('January 2027')
    await wrapper.find('[aria-label="Previous month"]').trigger('click')
    await wrapper.find('[aria-label="Previous month"]').trigger('click')
    expect(wrapper.find('[role="grid"]').attributes('aria-label')).toBe('November 2026')

    await wrapper.find('.today-btn').trigger('click')
    expect(store.selected).toBe('2026-12-11')
  })
})

describe('CalendarEditor: the keyboard', () => {
  const press = async (key) => {
    await wrapper.find(`[data-day="${store.selected}"]`).trigger('keydown', { key })
    await nextTick(); await nextTick()
  }

  it.each([
    ['ArrowRight', '2026-12-12'], ['ArrowLeft', '2026-12-10'], ['ArrowDown', '2026-12-18'], ['ArrowUp', '2026-12-04'],
    ['Home', '2026-12-07'], ['End', '2026-12-13']
  ])('%s moves the focus to %s without selecting', async (key, expected) => {
    setup()
    mountEditor()
    await press(key)
    expect(document.activeElement.dataset.day).toBe(expected)
    expect(store.selected).toBe('2026-12-11')
  })

  it('carries on into the next month when the arrow leaves the grid month', async () => {
    setup()
    store.select('2026-12-31')
    mountEditor()
    await press('ArrowRight')
    expect(store.visible).toEqual({ year: 2027, month: 1 })
    expect(document.activeElement.dataset.day).toBe('2027-01-01')
  })

  it('PageDown and PageUp change the month and keep the day, or the last day that exists', async () => {
    setup()
    store.select('2026-01-31')
    mountEditor()
    await press('PageDown')
    expect(document.activeElement.dataset.day).toBe('2026-02-28')
    await press('PageUp')
    expect(document.activeElement.dataset.day).toBe('2026-01-28')
  })

  it('ignores other keys, so typing and Tab keep working', async () => {
    setup()
    mountEditor()
    const event = new KeyboardEvent('keydown', { key: 'a', cancelable: true, bubbles: true })
    day('2026-12-11').element.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
  })
})

describe('CalendarEditor: adding an event', () => {
  beforeEach(() => service.createEvent.mockImplementation(async (body) => ({ id: 'new', ...body })))

  it('says which day the event goes to', async () => {
    setup()
    mountEditor()
    expect(wrapper.find('.add .section-label').text()).toContain('Friday, December 11')
    await day('2026-12-15').trigger('click')
    expect(wrapper.find('.add .section-label').text()).toContain('Tuesday, December 15')
  })

  it('creates the event on the selected day and clears the form', async () => {
    setup()
    mountEditor()
    await day('2026-12-15').trigger('click')
    await wrapper.find('.cal-title').setValue('Dentist')
    await wrapper.find('.cal-time').setValue('09:30')
    await wrapper.find('.cal-note').setValue('Bring the card')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(service.createEvent).toHaveBeenCalledWith({ title: 'Dentist', date: '2026-12-15', time: '09:30', end_time: null, note: 'Bring the card' })
    expect(wrapper.find('.cal-title').element.value).toBe('')
    expect(wrapper.find('.cal-time').element.value).toBe('')
    expect(document.activeElement).toBe(wrapper.find('.cal-title').element)
    expect(day('2026-12-15').find('.dot').exists()).toBe(true)
  })

  it('creates on Enter in the title field', async () => {
    setup()
    mountEditor()
    await wrapper.find('.cal-title').setValue('Quick')
    await wrapper.find('form').trigger('submit')
    expect(service.createEvent).toHaveBeenCalledOnce()
  })

  it('does not create an event without a title, and moves the focus to the title', async () => {
    setup()
    mountEditor()
    await wrapper.find('.cal-title').setValue('   ')
    await wrapper.find('form').trigger('submit')
    expect(service.createEvent).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(wrapper.find('.cal-title').element)
  })

  it('names all of its fields for a screen reader', () => {
    setup()
    mountEditor()
    for (const input of wrapper.findAll('.add input')) expect(input.attributes('aria-label'), input.html()).toBeTruthy()
  })
})

describe('CalendarAgenda', () => {
  const events = () => [
    ev('d1', '2026-12-11', '09:00', 'Dentist'),
    { ...ev('d2', '2026-12-11', null, 'Birthday'), note: 'Buy a cake' },
    ev('n1', '2026-12-14', '18:00', 'Choir'),
    ev('n2', '2026-12-20', null, 'Party')
  ]

  it('names the selected day and lists its events, all-day first', () => {
    setup(events())
    mountAgenda()
    expect(wrapper.find('#agenda-day').text()).toBe('Friday, December 11')
    expect(wrapper.findAll('.event-title').map(i => i.element.value)).toEqual(['Birthday', 'Dentist'])
  })

  it('shows the time and the note of an event in fields', () => {
    setup(events())
    mountAgenda()
    const rows = wrapper.findAll('.event')
    expect(rows[0].find('.event-note').element.value).toBe('Buy a cake')
    expect(rows[1].find('.event-time').element.value).toBe('09:00')
    expect(rows[0].find('.event-time').element.value).toBe('')
  })

  it('says so when nothing is planned', () => {
    setup(events())
    store.select('2026-12-12')
    mountAgenda()
    expect(wrapper.text()).toContain('Nothing planned for this day.')
  })

  it('lists the events after the selected day, and selecting one opens its day', async () => {
    setup(events())
    mountAgenda()
    const upcoming = wrapper.findAll('.upcoming')
    expect(upcoming).toHaveLength(2)
    expect(upcoming[0].text()).toContain('Choir')
    expect(upcoming[0].text()).toContain('Mon, Dec 14')
    expect(upcoming[1].text()).toContain('All day')
    await upcoming[0].trigger('click')
    expect(store.selected).toBe('2026-12-14')
  })

  it('gives each upcoming event a full spoken label', () => {
    setup(events())
    mountAgenda()
    expect(wrapper.findAll('.upcoming')[0].attributes('aria-label')).toBe('Monday, December 14, 18:00: Choir')
    expect(wrapper.findAll('.upcoming')[1].attributes('aria-label')).toBe('Sunday, December 20: Party')
  })

  it('limits the list to eight and says how many more there are', () => {
    setup(Array.from({ length: 11 }, (_, i) => ev(`e${i}`, `2026-12-${String(12 + i).padStart(2, '0')}`)))
    mountAgenda()
    expect(wrapper.findAll('.upcoming')).toHaveLength(8)
    expect(wrapper.text()).toContain('and 3 more')
  })

  it('says so when nothing follows', () => {
    setup([ev('a', '2026-12-11')])
    mountAgenda()
    expect(wrapper.text()).toContain('Nothing after this day.')
  })

  describe('editing in place', () => {
    it('saves a new title when the field changes', async () => {
      setup(events())
      mountAgenda()
      const input = wrapper.findAll('.event-title')[1]
      input.element.value = 'Doctor'
      await input.trigger('change')
      expect(service.updateEvent).toHaveBeenCalledWith(expect.objectContaining({ id: 'd1', title: 'Doctor' }))
    })

    it('puts the old title back when the field is emptied', async () => {
      setup(events())
      mountAgenda()
      const input = wrapper.findAll('.event-title')[1]
      input.element.value = '  '
      await input.trigger('change')
      expect(input.element.value).toBe('Dentist')
      expect(service.updateEvent).toHaveBeenCalledWith(expect.objectContaining({ title: 'Dentist' }))
    })

    it('saves a new time, a cleared time and a new note', async () => {
      setup(events())
      mountAgenda()
      const time = wrapper.findAll('.event-time')[1]
      time.element.value = '11:15'
      await time.trigger('change')
      expect(service.updateEvent).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'd1', time: '11:15' }))

      const note = wrapper.findAll('.event-note')[0]
      note.element.value = 'Changed'
      await note.trigger('change')
      expect(service.updateEvent).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'd2', note: 'Changed' }))
    })

    it('names every field after its event', () => {
      setup(events())
      mountAgenda()
      for (const input of wrapper.findAll('.event input')) expect(input.attributes('aria-label')).toMatch(/Dentist|Birthday/)
    })
  })

  describe('deleting', () => {
    it('asks first and deletes after a yes', async () => {
      setup(events())
      mountAgenda()
      confirmDialog.mockResolvedValue(true)
      await wrapper.find('[aria-label="Delete Dentist"]').trigger('click')
      await nextTick()
      expect(confirmDialog).toHaveBeenCalledOnce()
      expect(service.deleteEvent).toHaveBeenCalledWith('d1')
    })

    it('keeps the event after a no', async () => {
      setup(events())
      mountAgenda()
      confirmDialog.mockResolvedValue(false)
      await wrapper.find('[aria-label="Delete Dentist"]').trigger('click')
      await nextTick()
      expect(service.deleteEvent).not.toHaveBeenCalled()
    })
  })
})

describe('calendar manifest', () => {
  it('starts hidden, so an update does not change an existing diary', () => {
    expect(calendar.defaultOn).toBe(false)
  })

  it('names the pages after the month and the agenda, and counts upcoming events', () => {
    setup([ev('past', '2026-12-01'), ev('today', '2026-12-11'), ev('later', '2027-02-01')])
    expect(calendar.headings(store)).toEqual({ left: 'December 2026', right: 'Agenda', count: '2 upcoming events' })
    store.events = [ev('one', '2026-12-11')]
    expect(calendar.headings(store).count).toBe('1 upcoming event')
  })

  it('follows the visible month in its heading', () => {
    setup()
    store.shiftMonth(2)
    expect(calendar.headings(store).left).toBe('February 2027')
  })

  it('counts every event, for the empty state of the app', () => {
    setup([ev('a', '2020-01-01')])
    expect(calendar.count(store)).toBe(1)
  })
})

describe('end times in the form and the agenda', () => {
  beforeEach(() => service.createEvent.mockImplementation(async (body) => ({ id: 'new', ...body })))

  it('saves a start and an end time', async () => {
    setup()
    mountEditor()
    await wrapper.find('.cal-title').setValue('Meeting')
    await wrapper.find('.cal-time:not(.cal-end)').setValue('14:00')
    await wrapper.find('.cal-end').setValue('15:30')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(service.createEvent).toHaveBeenCalledWith(expect.objectContaining({ time: '14:00', end_time: '15:30' }))
    expect(wrapper.find('.cal-end').element.value).toBe('')
  })

  it('says why an end that is not after the start cannot be saved, and does not save it', async () => {
    setup()
    mountEditor()
    await wrapper.find('.cal-title').setValue('Meeting')
    await wrapper.find('.cal-time:not(.cal-end)').setValue('14:00')
    await wrapper.find('.cal-end').setValue('13:00')
    expect(wrapper.find('.problem').text()).toBe('The end must be after the start')
    expect(wrapper.find('.cal-end').attributes('aria-invalid')).toBe('true')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(service.createEvent).not.toHaveBeenCalled()
  })

  it('asks for a start time before an end time', async () => {
    setup()
    mountEditor()
    await wrapper.find('.cal-end').setValue('13:00')
    expect(wrapper.find('.problem').text()).toBe('Set a start time first')
  })

  it('shows the end time and the duration of an event, and saves a change', async () => {
    setup([{ ...ev('a', '2026-12-11', '09:00', 'Dentist'), end_time: '10:30' }])
    mountAgenda()
    expect(wrapper.find('.event-end').element.value).toBe('10:30')
    expect(wrapper.find('.event-dur').text()).toBe('1 h 30 min')
    wrapper.find('.event-end').element.value = '11:00'
    await wrapper.find('.event-end').trigger('change')
    expect(service.updateEvent).toHaveBeenCalledWith(expect.objectContaining({ end_time: '11:00' }))
  })

  it('puts the old end time back when the new one is not after the start', async () => {
    setup([{ ...ev('a', '2026-12-11', '09:00', 'Dentist'), end_time: '10:00' }])
    mountAgenda()
    const field = wrapper.find('.event-end')
    field.element.value = '08:00'
    await field.trigger('change')
    await flushPromises()
    expect(field.element.value).toBe('10:00')
    expect(service.updateEvent).not.toHaveBeenCalled()
  })

  it('does not allow an end time for an all-day event', () => {
    setup([ev('a', '2026-12-11', null, 'Holiday')])
    mountAgenda()
    expect(wrapper.find('.event-end').attributes('disabled')).toBeDefined()
  })

  it('shows the range of an upcoming event', () => {
    setup([{ ...ev('n', '2026-12-14', '18:00', 'Choir'), end_time: '19:00' }])
    mountAgenda()
    expect(wrapper.find('.up-time').text()).toBe('18:00–19:00')
    expect(wrapper.find('.upcoming').attributes('aria-label')).toBe('Monday, December 14, 18:00 to 19:00, 1 h: Choir')
  })
})

describe('the views of the calendar', () => {
  const events = () => [
    ev('d', '2026-12-11', '09:00', 'Dentist'),
    { ...ev('c', '2026-12-14', '18:00', 'Choir'), end_time: '19:30' },
    ev('p', '2026-12-30', null, 'Party')
  ]

  it('switches between month, week and agenda, and says which one is shown', async () => {
    setup(events())
    mountEditor()
    const buttons = wrapper.findAll('.view-btn')
    expect(buttons.map(b => b.text())).toEqual(['Month', 'Week', 'Agenda'])
    expect(buttons[0].attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('[role="grid"]').exists()).toBe(true)

    await buttons[1].trigger('click')
    expect(wrapper.find('[role="grid"]').exists()).toBe(false)
    expect(wrapper.find('.week').exists()).toBe(true)
    expect(buttons[1].attributes('aria-pressed')).toBe('true')

    await buttons[2].trigger('click')
    expect(wrapper.find('.list-view').exists()).toBe(true)
  })

  it('keeps the form in every view', async () => {
    setup()
    mountEditor()
    for (const button of wrapper.findAll('.view-btn')) {
      await button.trigger('click')
      expect(wrapper.find('.cal-title').exists()).toBe(true)
    }
  })

  it('names the paging buttons after the view, and has none in the agenda', async () => {
    setup()
    mountEditor()
    expect(wrapper.find('[aria-label="Next month"]').exists()).toBe(true)
    await wrapper.findAll('.view-btn')[1].trigger('click')
    expect(wrapper.find('[aria-label="Next week"]').exists()).toBe(true)
    await wrapper.find('[aria-label="Next week"]').trigger('click')
    expect(store.selected).toBe('2026-12-18')
    await wrapper.findAll('.view-btn')[2].trigger('click')
    expect(wrapper.find('[aria-label="Next week"]').exists()).toBe(false)
    expect(wrapper.find('[aria-label="Next month"]').exists()).toBe(false)
  })

  it('shows the seven days of the week with their events and times', () => {
    setup(events())
    store.select('2026-12-14')
    wrapper = mount(CalendarWeek, { global: { plugins: [pinia] } })
    const blocks = wrapper.findAll('.day-block')
    expect(blocks).toHaveLength(7)
    expect(blocks[0].attributes('aria-label')).toBe('Monday, December 14')
    expect(blocks[0].find('.when').text()).toBe('18:00 to 19:30, 1 h 30 min')
    expect(blocks[1].text()).toContain('No events')
  })

  it('marks today and the selected day in the week, and selects a day on click', async () => {
    setup(events())
    wrapper = mount(CalendarWeek, { global: { plugins: [pinia] } })
    const heads = wrapper.findAll('.day-head')
    expect(heads[4].attributes('aria-current')).toBe('date')
    expect(heads[4].attributes('aria-pressed')).toBe('true')
    await heads[5].trigger('click')
    expect(store.selected).toBe('2026-12-12')
  })

  it('lists the events from the selected day on, grouped by day', () => {
    setup(events())
    wrapper = mount(CalendarList, { global: { plugins: [pinia] } })
    const groups = wrapper.findAll('.group')
    expect(groups.map(g => g.find('.group-head').text())).toEqual(['Today, Friday, December 11', 'Monday, December 14', 'Wednesday, December 30'])
    expect(groups[2].find('.when').text()).toBe('All day')
  })

  it('leaves out earlier days and says so when nothing is left', async () => {
    setup(events())
    store.select('2027-02-01')
    wrapper = mount(CalendarList, { global: { plugins: [pinia] } })
    expect(wrapper.text()).toContain('Nothing planned from this day on.')
  })

  it('limits the agenda to 40 events and says how many more there are', () => {
    setup(Array.from({ length: 45 }, (_, i) => ev(`e${i}`, '2026-12-20', `${String(8 + Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`)))
    wrapper = mount(CalendarList, { global: { plugins: [pinia] } })
    expect(wrapper.findAll('.item')).toHaveLength(40)
    expect(wrapper.text()).toContain('and 5 more')
  })
})
