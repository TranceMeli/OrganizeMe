import { lazyPage } from '../lazyPage'
import { plural } from '@/utils/plural'
import { useCalendarStore } from './stores/calendarStore'
import { formatMonthDay, formatTimeRange, monthName } from '@/utils/dates'
import { matches, snippet } from '@/utils/search'

// The calendar describes itself to the app like every tool. Colours are the CSS tokens
// --tool-calendar and --tool-calendar-hover.
export default {
  id: 'calendar',
  label: 'Calendar',
  short: 'Plan',
  description: 'Keep dates and appointments in a month view.',
  // A new tool starts hidden, so an update never changes what an existing diary shows
  defaultOn: false,
  shortcut: 5,
  icon: 'M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM4 10h16M8 4v4M16 4v4',
  left: lazyPage(() => import('./components/CalendarEditor.vue')),
  right: lazyPage(() => import('./components/CalendarAgenda.vue'), { quiet: true }),
  useStore: useCalendarStore,
  load: (store) => store.fetchEvents(),
  count: (store) => store.events.length,
  // The month with its form is the invitation, so "new" moves the cursor into the title field
  create: () => document.querySelector('.cal-title')?.focus(),
  headings: (store) => ({
    left: `${monthName(store.visible.month)} ${store.visible.year}`,
    right: 'Agenda',
    count: plural(store.upcomingCount, 'upcoming event', 'upcoming events')
  }),
  quickAdd: {
    label: 'Event',
    fields: ['title', 'date', 'time'],
    dateLabel: 'Day, today if empty',
    create: (store, { title, date, time }) => store.createEvent({ title, date: date || undefined, time })
  },
  search: (store, query) => store.events
    .filter(event => matches(query, event.title, event.note))
    .map(event => ({
      id: event.id,
      title: event.title,
      detail: `${formatMonthDay(event.date)}, ${formatTimeRange(event.time, event.end_time)}${event.note ? ' – ' + snippet(event.note, query, 40) : ''}`
    })),
  reveal: (store, id) => {
    const event = store.events.find(e => e.id === id)
    if (event) store.select(event.date)
  },
  empty: null
}
