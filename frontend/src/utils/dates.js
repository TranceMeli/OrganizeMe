// Date maths for the calendar. A day is a plain "YYYY-MM-DD" string everywhere, and a month is
// { year, month } with month 1 to 12. The only Date objects are built with Date.UTC and read with
// the UTC getters, so the time zone of the browser can never move a day.

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
  'September', 'October', 'November', 'December']
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export const monthName = (month) => MONTHS[month - 1]
export const weekdayName = (index) => WEEKDAYS[index]
/** Column headings of the grid. The week starts on Monday. */
export const weekdayShort = WEEKDAYS.map(name => name.slice(0, 2))

const pad = (n, width = 2) => String(n).padStart(width, '0')

export const toIso = (year, month, day) => `${pad(year, 4)}-${pad(month)}-${pad(day)}`

export function parseIso(iso) {
  const [year, month, day] = iso.split('-').map(Number)
  return { year, month, day }
}

export const isLeapYear = (year) => year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)

export function daysInMonth(year, month) {
  return [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]
}

/** 0 for Monday up to 6 for Sunday. */
export function weekdayIndex(iso) {
  const { year, month, day } = parseIso(iso)
  const date = new Date(0)
  date.setUTCFullYear(year, month - 1, day) // Date.UTC would map years 0 to 99 to 1900 to 1999
  return (date.getUTCDay() + 6) % 7
}

export function addDays(iso, days) {
  const { year, month, day } = parseIso(iso)
  const date = new Date(0)
  date.setUTCFullYear(year, month - 1, day + days)
  return toIso(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate())
}

export function addMonths({ year, month }, months) {
  const index = year * 12 + (month - 1) + months
  return { year: Math.floor(index / 12), month: (index % 12 + 12) % 12 + 1 }
}

/** The day of the month closest to `day` that exists in the given month: 31 January + 1 month = 28 or 29 February. */
export function clampToMonth(iso, { year, month }) {
  return toIso(year, month, Math.min(parseIso(iso).day, daysInMonth(year, month)))
}

/** Today in the time zone of the user, as a plain day. */
export function todayIso(now = new Date()) {
  return toIso(now.getFullYear(), now.getMonth() + 1, now.getDate())
}

/**
 * The weeks to show for a month: every row has seven days from Monday to Sunday, days of the
 * neighbouring months fill the first and last row. Only as many rows as the month needs.
 */
export function monthGrid({ year, month }) {
  const first = toIso(year, month, 1)
  const start = addDays(first, -weekdayIndex(first))
  const rows = Math.ceil((weekdayIndex(first) + daysInMonth(year, month)) / 7)
  const weeks = []
  for (let week = 0; week < rows; week++) {
    weeks.push(Array.from({ length: 7 }, (_, day) => {
      const iso = addDays(start, week * 7 + day)
      const parsed = parseIso(iso)
      return { iso, day: parsed.day, inMonth: parsed.month === month && parsed.year === year }
    }))
  }
  return weeks
}

/** "Friday, December 11" */
export function formatDay(iso) {
  const { month, day } = parseIso(iso)
  return `${WEEKDAYS[weekdayIndex(iso)]}, ${monthName(month)} ${day}`
}

/** "Fri, Dec 11" for the list of upcoming events. */
export function formatShortDay(iso) {
  const { month, day } = parseIso(iso)
  return `${WEEKDAYS[weekdayIndex(iso)].slice(0, 3)}, ${monthName(month).slice(0, 3)} ${day}`
}

/** Sorts events by day, all-day first, then by time. Keeps the order of events that are equal. */
export function sortEvents(events) {
  return [...events].sort((a, b) =>
    a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? ''))
}

/** "Dec 14" */
export function formatMonthDay(iso) {
  const { month, day } = parseIso(iso)
  return `${monthName(month).slice(0, 3)} ${day}`
}

/**
 * How a due day relates to today: 'overdue', 'today' or 'later', and null without a due day.
 * Both are plain "YYYY-MM-DD" strings, which compare correctly as text.
 */
export function dueStatus(due, today = todayIso()) {
  if (!due) return null
  if (due < today) return 'overdue'
  return due === today ? 'today' : 'later'
}

/** "Today", "Tomorrow", or "" for any other day. */
export function relativeDay(iso, today = todayIso()) {
  if (iso === today) return 'Today'
  return iso === addDays(today, 1) ? 'Tomorrow' : ''
}

/** "Today, Friday, December 11" for today and tomorrow, otherwise "Friday, December 11". */
export function formatDayRelative(iso, today = todayIso()) {
  const rel = relativeDay(iso, today)
  return rel ? `${rel}, ${formatDay(iso)}` : formatDay(iso)
}

/** "Today, Dec 11" for today and tomorrow, otherwise "Fri, Dec 11". */
export function formatShortDayRelative(iso, today = todayIso()) {
  const rel = relativeDay(iso, today)
  if (!rel) return formatShortDay(iso)
  return `${rel}, ${formatShortDay(iso).split(', ')[1]}`
}

const toMinutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

/** "1 h", "45 min", "1 h 30 min" for two times on the same day. */
export function formatDuration(start, end) {
  const minutes = toMinutes(end) - toMinutes(start)
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return [hours ? `${hours} h` : '', rest ? `${rest} min` : ''].filter(Boolean).join(' ')
}

/** "09:00 to 10:00, 1 h", "09:00", or "All day". */
export function formatTimeRange(time, end) {
  if (!time) return 'All day'
  return end ? `${time} to ${end}, ${formatDuration(time, end)}` : time
}
