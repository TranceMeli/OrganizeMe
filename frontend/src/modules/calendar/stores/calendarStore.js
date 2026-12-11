import { defineStore } from 'pinia'
import { confirmDialog } from '@/composables/useDialog'
import { addDays, addMonths, clampToMonth, parseIso, sortEvents, todayIso, weekdayIndex } from '@/utils/dates'
import {
  getEvents,
  createEvent as apiCreate,
  updateEvent as apiUpdate,
  deleteEvent as apiDelete
} from '../services/calendarService'

const VIEW_KEY = 'organizeme-calendar-view'
export const VIEWS = ['month', 'week', 'agenda']

function savedView() {
  try {
    const view = localStorage.getItem(VIEW_KEY)
    return VIEWS.includes(view) ? view : 'month'
  } catch { return 'month' } // storage can be blocked, the calendar works without it
}

const monthOf = (iso) => { const { year, month } = parseIso(iso); return { year, month } }

export const useCalendarStore = defineStore('calendar', {
  state: () => ({
    events: [],
    loaded: false,
    // The day the agenda shows, and the month the grid shows. They move together: choosing a day
    // in another month, or paging to another month, keeps the selected day inside the visible month.
    selected: todayIso(),
    visible: monthOf(todayIso()),
    // 'month', 'week' or 'agenda', remembered in the browser
    view: savedView()
  }),

  getters: {
    byDay: (state) => {
      const days = new Map()
      for (const event of state.events) {
        if (!days.has(event.date)) days.set(event.date, [])
        days.get(event.date).push(event)
      }
      return days
    },
    onSelectedDay() { return this.byDay.get(this.selected) ?? [] },
    /** Everything after the selected day, soonest first. */
    /** The seven days of the week of the selected day, Monday first. */
    weekDays: (state) => {
      const start = addDays(state.selected, -weekdayIndex(state.selected))
      return Array.from({ length: 7 }, (_, i) => addDays(start, i))
    },
    afterSelectedDay: (state) => state.events.filter(event => event.date > state.selected),
    /** Events from today on, which is what the count in the page heading says. */
    upcomingCount: (state) => state.events.filter(event => event.date >= todayIso()).length
  },

  actions: {
    async fetchEvents() {
      this.events = sortEvents(await getEvents())
      this.loaded = true
    },

    select(iso) {
      this.selected = iso
      this.visible = monthOf(iso)
    },

    showMonth(month) {
      this.visible = month
      if (monthOf(this.selected).year !== month.year || monthOf(this.selected).month !== month.month) {
        this.selected = clampToMonth(this.selected, month)
      }
    },

    shiftMonth(months) { this.showMonth(addMonths(this.visible, months)) },

    goToToday() { this.select(todayIso()) },

    setView(view) {
      if (!VIEWS.includes(view)) return
      this.view = view
      try { localStorage.setItem(VIEW_KEY, view) } catch { /* the choice is just not remembered */ }
    },

    /** Previous (-1) or next (1) month, or week in the week view. */
    page(direction) {
      if (this.view === 'week') this.select(addDays(this.selected, 7 * direction))
      else this.shiftMonth(direction)
    },

    /** `fields` is { title, date, time, end_time, note }. An empty title is ignored. */
    async createEvent(fields) {
      const title = fields.title?.trim()
      if (!title) return
      const time = fields.time || null
      const end = time ? fields.end_time || null : null // an end time needs a start time
      const saved = await apiCreate({ title, date: fields.date ?? this.selected, time, end_time: end, note: fields.note ?? '' })
      this.events = sortEvents([...this.events, saved])
    },

    /** Changes some fields of an event. A title that would be empty keeps the old one. */
    async updateEvent(id, changes) {
      const event = this.events.find(e => e.id === id)
      if (!event) return
      const next = { ...event, ...changes }
      next.title = next.title?.trim() || event.title
      next.time = next.time || null
      next.end_time = next.time ? next.end_time || null : null
      // An end that is not after the start is refused, the field goes back to its old value
      if (next.end_time && next.end_time <= next.time) return false
      // The edit shows at once. If the request fails, the save indicator offers a retry.
      Object.assign(event, next)
      this.events = sortEvents(this.events)
      await apiUpdate(next)
    },

    async deleteEvent(id) {
      const event = this.events.find(e => e.id === id)
      const ok = await confirmDialog({
        title: 'Delete event?',
        message: `“${event?.title || 'Untitled'}” will be deleted permanently.`
      })
      if (!ok) return
      await apiDelete(id)
      this.events = this.events.filter(e => e.id !== id)
    }
  }
})
