import { defineStore } from 'pinia'
import { confirmDialog } from '@/composables/useDialog'
import { addMonths, clampToMonth, parseIso, sortEvents, todayIso } from '@/utils/dates'
import {
  getEvents,
  createEvent as apiCreate,
  updateEvent as apiUpdate,
  deleteEvent as apiDelete
} from '../services/calendarService'

const monthOf = (iso) => { const { year, month } = parseIso(iso); return { year, month } }

export const useCalendarStore = defineStore('calendar', {
  state: () => ({
    events: [],
    loaded: false,
    // The day the agenda shows, and the month the grid shows. They move together: choosing a day
    // in another month, or paging to another month, keeps the selected day inside the visible month.
    selected: todayIso(),
    visible: monthOf(todayIso())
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

    /** `fields` is { title, date, time, note }. An empty title is ignored. */
    async createEvent(fields) {
      const title = fields.title?.trim()
      if (!title) return
      const saved = await apiCreate({ title, date: fields.date ?? this.selected, time: fields.time || null, note: fields.note ?? '' })
      this.events = sortEvents([...this.events, saved])
    },

    /** Changes some fields of an event. A title that would be empty keeps the old one. */
    async updateEvent(id, changes) {
      const event = this.events.find(e => e.id === id)
      if (!event) return
      const next = { ...event, ...changes }
      next.title = next.title?.trim() || event.title
      next.time = next.time || null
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
