import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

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

let store
const ev = (id, date, time = null, title = id) => ({ id, title, date, time, note: '' })

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 11, 12, 0)) // Friday, December 11, 2026
  setActivePinia(createPinia())
  store = useCalendarStore()
  service.updateEvent.mockResolvedValue()
  service.deleteEvent.mockResolvedValue()
})
afterEach(() => vi.useRealTimers())

describe('calendarStore', () => {
  it('starts on today, in the month of today', () => {
    expect(store.selected).toBe('2026-12-11')
    expect(store.visible).toEqual({ year: 2026, month: 12 })
    expect(store.loaded).toBe(false)
  })

  it('loads the events sorted by day and time', async () => {
    service.getEvents.mockResolvedValue([ev('b', '2026-12-12'), ev('a', '2026-12-11', '09:00'), ev('c', '2026-12-11')])
    await store.fetchEvents()
    expect(store.events.map(e => e.id)).toEqual(['c', 'a', 'b'])
    expect(store.loaded).toBe(true)
  })

  describe('days and months', () => {
    it('selecting a day in another month shows that month', () => {
      store.select('2027-02-03')
      expect(store.visible).toEqual({ year: 2027, month: 2 })
    })

    it('paging keeps the selected day inside the visible month, and never past its last day', () => {
      store.select('2026-01-31')
      store.shiftMonth(1)
      expect(store.visible).toEqual({ year: 2026, month: 2 })
      expect(store.selected).toBe('2026-02-28')
    })

    it('pages over a year end in both directions', () => {
      store.shiftMonth(1)
      expect(store.visible).toEqual({ year: 2027, month: 1 })
      store.shiftMonth(-2)
      expect(store.visible).toEqual({ year: 2026, month: 11 })
    })

    it('goes back to today', () => {
      store.select('2030-06-01')
      store.goToToday()
      expect(store.selected).toBe('2026-12-11')
      expect(store.visible).toEqual({ year: 2026, month: 12 })
    })

    it('does not move the selected day when the month is shown again', () => {
      store.select('2026-12-20')
      store.showMonth({ year: 2026, month: 12 })
      expect(store.selected).toBe('2026-12-20')
    })
  })

  describe('what the pages show', () => {
    beforeEach(() => {
      store.events = [ev('past', '2026-12-01'), ev('today', '2026-12-11', '08:00'), ev('later', '2026-12-11', '17:00'),
        ev('tomorrow', '2026-12-12'), ev('next year', '2027-01-05')]
    })

    it('groups events by day', () => {
      expect([...store.byDay.keys()]).toEqual(['2026-12-01', '2026-12-11', '2026-12-12', '2027-01-05'])
      expect(store.byDay.get('2026-12-11').map(e => e.id)).toEqual(['today', 'later'])
    })

    it('lists the events of the selected day and the ones after it', () => {
      expect(store.onSelectedDay.map(e => e.id)).toEqual(['today', 'later'])
      expect(store.afterSelectedDay.map(e => e.id)).toEqual(['tomorrow', 'next year'])
      store.select('2026-12-01')
      expect(store.onSelectedDay.map(e => e.id)).toEqual(['past'])
      expect(store.afterSelectedDay).toHaveLength(4)
    })

    it('counts the events from today on, whatever day is selected', () => {
      expect(store.upcomingCount).toBe(4)
      store.select('2030-01-01')
      expect(store.upcomingCount).toBe(4)
    })
  })

  describe('createEvent', () => {
    it('saves on the selected day and keeps the list sorted', async () => {
      store.events = [ev('late', '2026-12-11', '20:00')]
      service.createEvent.mockImplementation(async (body) => ({ id: 'new', ...body }))
      await store.createEvent({ title: '  Dentist ', time: '09:00' })

      expect(service.createEvent).toHaveBeenCalledWith({ title: 'Dentist', date: '2026-12-11', time: '09:00', end_time: null, note: '' })
      expect(store.events.map(e => e.id)).toEqual(['new', 'late'])
    })

    it('sends an empty time as no time', async () => {
      service.createEvent.mockImplementation(async (body) => ({ id: 'new', ...body }))
      await store.createEvent({ title: 'Holiday', time: '' })
      expect(service.createEvent.mock.calls[0][0].time).toBeNull()
    })

    it('ignores a title that is empty or only spaces', async () => {
      await store.createEvent({ title: '   ' })
      await store.createEvent({})
      expect(service.createEvent).not.toHaveBeenCalled()
    })

    it('keeps the list when the request fails', async () => {
      service.createEvent.mockRejectedValue(new Error('down'))
      await expect(store.createEvent({ title: 'x' })).rejects.toThrow()
      expect(store.events).toEqual([])
    })
  })

  describe('updateEvent', () => {
    beforeEach(() => { store.events = [ev('a', '2026-12-11', '09:00', 'Dentist'), ev('b', '2026-12-11', '10:00', 'Gym')] })

    it('changes the event at once and saves all of its fields', async () => {
      const promise = store.updateEvent('a', { title: 'Doctor' })
      expect(store.events[0].title).toBe('Doctor')
      await promise
      expect(service.updateEvent).toHaveBeenCalledWith({ id: 'a', title: 'Doctor', date: '2026-12-11', time: '09:00', end_time: null, note: '' })
    })

    it('moves an event to its new place when the time changes', async () => {
      await store.updateEvent('a', { time: '11:00' })
      expect(store.events.map(e => e.id)).toEqual(['b', 'a'])
    })

    it('turns an emptied time into an all-day event, which sorts first', async () => {
      await store.updateEvent('b', { time: '' })
      expect(store.events[0]).toMatchObject({ id: 'b', time: null })
      expect(service.updateEvent.mock.calls[0][0].time).toBeNull()
    })

    it('keeps the old title when the new one is empty', async () => {
      await store.updateEvent('a', { title: '   ' })
      expect(store.events.find(e => e.id === 'a').title).toBe('Dentist')
    })

    it('does nothing for an event that is gone', async () => {
      await store.updateEvent('missing', { title: 'x' })
      expect(service.updateEvent).not.toHaveBeenCalled()
    })
  })

  describe('deleteEvent', () => {
    beforeEach(() => { store.events = [ev('a', '2026-12-11', null, 'Dentist'), ev('b', '2026-12-12')] })

    it('asks first, and names the event', async () => {
      confirmDialog.mockResolvedValue(false)
      await store.deleteEvent('a')
      expect(confirmDialog).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('Dentist') }))
    })

    it('keeps the event when the user cancels', async () => {
      confirmDialog.mockResolvedValue(false)
      await store.deleteEvent('a')
      expect(service.deleteEvent).not.toHaveBeenCalled()
      expect(store.events).toHaveLength(2)
    })

    it('deletes after the user confirms', async () => {
      confirmDialog.mockResolvedValue(true)
      await store.deleteEvent('a')
      expect(service.deleteEvent).toHaveBeenCalledWith('a')
      expect(store.events.map(e => e.id)).toEqual(['b'])
    })

    it('keeps the event when the request fails', async () => {
      confirmDialog.mockResolvedValue(true)
      service.deleteEvent.mockRejectedValue(new Error('down'))
      await expect(store.deleteEvent('a')).rejects.toThrow()
      expect(store.events).toHaveLength(2)
    })
  })

  describe('end times', () => {
    beforeEach(() => { store.events = [{ ...ev('a', '2026-12-11', '09:00', 'Dentist'), end_time: '10:00' }] })

    it('saves an end time with a new event, and only together with a start time', async () => {
      service.createEvent.mockImplementation(async (body) => ({ id: 'n', ...body }))
      await store.createEvent({ title: 'Meeting', time: '14:00', end_time: '15:30' })
      expect(service.createEvent).toHaveBeenLastCalledWith(expect.objectContaining({ time: '14:00', end_time: '15:30' }))
      await store.createEvent({ title: 'Holiday', end_time: '15:30' })
      expect(service.createEvent).toHaveBeenLastCalledWith(expect.objectContaining({ time: null, end_time: null }))
    })

    it('changes and clears the end time', async () => {
      await store.updateEvent('a', { end_time: '11:00' })
      expect(service.updateEvent).toHaveBeenLastCalledWith(expect.objectContaining({ end_time: '11:00' }))
      await store.updateEvent('a', { end_time: '' })
      expect(store.events[0].end_time).toBeNull()
    })

    it('refuses an end that is not after the start, and changes nothing', async () => {
      expect(await store.updateEvent('a', { end_time: '09:00' })).toBe(false)
      expect(await store.updateEvent('a', { end_time: '08:00' })).toBe(false)
      expect(await store.updateEvent('a', { time: '10:30' })).toBe(false)
      expect(store.events[0]).toMatchObject({ time: '09:00', end_time: '10:00' })
      expect(service.updateEvent).not.toHaveBeenCalled()
    })

    it('drops the end time when the start time is cleared', async () => {
      await store.updateEvent('a', { time: '' })
      expect(store.events[0]).toMatchObject({ time: null, end_time: null })
    })
  })

  describe('views', () => {
    beforeEach(() => localStorage.clear())

    it('starts in the month view and remembers the choice', () => {
      expect(store.view).toBe('month')
      store.setView('week')
      expect(store.view).toBe('week')
      expect(localStorage.getItem('organizeme-calendar-view')).toBe('week')

      setActivePinia(createPinia())
      expect(useCalendarStore().view).toBe('week')
    })

    it('ignores a view that does not exist, also a saved one', () => {
      store.setView('year')
      expect(store.view).toBe('month')
      localStorage.setItem('organizeme-calendar-view', 'nonsense')
      setActivePinia(createPinia())
      expect(useCalendarStore().view).toBe('month')
    })

    it('lists the week of the selected day from Monday to Sunday, also over a month end', () => {
      expect(store.weekDays).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'])
      store.select('2026-12-31')
      expect(store.weekDays[0]).toBe('2026-12-28')
      expect(store.weekDays[6]).toBe('2027-01-03')
    })

    it('pages by week in the week view and by month in the others', () => {
      store.setView('week')
      store.page(1)
      expect(store.selected).toBe('2026-12-18')
      store.page(-2)
      expect(store.selected).toBe('2026-12-04')
      store.setView('month')
      store.page(1)
      expect(store.visible).toEqual({ year: 2027, month: 1 })
    })

    it('moves the visible month along when a week crosses into another month', () => {
      store.setView('week')
      store.select('2026-12-28')
      store.page(1)
      expect(store.selected).toBe('2027-01-04')
      expect(store.visible).toEqual({ year: 2027, month: 1 })
    })
  })
})
