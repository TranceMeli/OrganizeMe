import { describe, expect, it } from 'vitest'
import {
  addDays, addMonths, clampToMonth, daysInMonth, formatDay, formatShortDay, isLeapYear, monthGrid,
  sortEvents, todayIso, toIso, weekdayIndex
} from '@/utils/dates'

describe('month lengths', () => {
  it.each([[2026, 1, 31], [2026, 2, 28], [2028, 2, 29], [2026, 4, 30], [2026, 12, 31]])(
    '%i-%i has %i days', (year, month, days) => expect(daysInMonth(year, month)).toBe(days))

  it('knows leap years, including the century rules', () => {
    expect([2024, 2000, 2400].every(isLeapYear)).toBe(true)
    expect([2026, 1900, 2100].some(isLeapYear)).toBe(false)
  })
})

describe('weekdays', () => {
  it('counts from Monday', () => {
    expect(weekdayIndex('2026-12-07')).toBe(0) // Monday
    expect(weekdayIndex('2026-12-11')).toBe(4) // Friday
    expect(weekdayIndex('2026-12-13')).toBe(6) // Sunday
  })

  it('gets a known day right across years and the leap day', () => {
    expect(weekdayIndex('2000-01-01')).toBe(5) // Saturday
    expect(weekdayIndex('2024-02-29')).toBe(3) // Thursday
    expect(weekdayIndex('2024-03-01')).toBe(4)
  })
})

describe('adding days and months', () => {
  it('crosses month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2026-12-11', 7)).toBe('2026-12-18')
  })

  it('pages through months in both directions', () => {
    expect(addMonths({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 })
    expect(addMonths({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 })
    expect(addMonths({ year: 2026, month: 5 }, -17)).toEqual({ year: 2024, month: 12 })
    expect(addMonths({ year: 2026, month: 5 }, 0)).toEqual({ year: 2026, month: 5 })
  })

  it('moves the day of the month into a shorter month instead of overflowing', () => {
    expect(clampToMonth('2026-01-31', { year: 2026, month: 2 })).toBe('2026-02-28')
    expect(clampToMonth('2028-01-31', { year: 2028, month: 2 })).toBe('2028-02-29')
    expect(clampToMonth('2026-03-15', { year: 2026, month: 4 })).toBe('2026-04-15')
  })
})

describe('the month grid', () => {
  it('starts on a Monday and has whole weeks', () => {
    const weeks = monthGrid({ year: 2026, month: 12 })
    expect(weeks.every(week => week.length === 7)).toBe(true)
    expect(weeks[0][0].iso).toBe('2026-11-30')
    expect(weeks[0][0].inMonth).toBe(false)
    expect(weeks[0][1].iso).toBe('2026-12-01')
    expect(weeks[0][1].inMonth).toBe(true)
    expect(weeks.every(week => weekdayIndex(week[0].iso) === 0)).toBe(true)
  })

  it('contains every day of the month once, in order', () => {
    for (const [year, month] of [[2026, 12], [2026, 2], [2028, 2], [2026, 6], [2024, 9]]) {
      const inMonth = monthGrid({ year, month }).flat().filter(d => d.inMonth).map(d => d.day)
      expect(inMonth).toEqual(Array.from({ length: daysInMonth(year, month) }, (_, i) => i + 1))
    }
  })

  it('has four rows for a February that starts on a Monday, and six for a long month that starts late', () => {
    // 1 Feb 2027 is a Monday and the month has 28 days: exactly four weeks
    expect(monthGrid({ year: 2027, month: 2 })).toHaveLength(4)
    // 1 Aug 2026 is a Saturday and the month has 31 days: six weeks
    expect(monthGrid({ year: 2026, month: 8 })).toHaveLength(6)
  })

  it('marks days of neighbouring months, also across a year end', () => {
    const weeks = monthGrid({ year: 2027, month: 1 })
    expect(weeks[0].filter(d => !d.inMonth).map(d => d.iso)).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'])
  })
})

describe('time zones', () => {
  it('never shifts a day, whatever the zone of the browser', () => {
    // The same maths must give the same days at midnight and just before it, in any zone
    for (const iso of ['2026-03-29', '2026-10-25', '2026-12-31', '2027-01-01', '2028-02-29']) {
      expect(addDays(addDays(iso, 1), -1)).toBe(iso)
      expect(weekdayIndex(iso)).toBe((weekdayIndex(addDays(iso, -1)) + 1) % 7)
    }
  })

  it('takes today from the local clock, not from UTC', () => {
    // 23:30 local time is still "today", even where UTC is already the next day
    expect(todayIso(new Date(2026, 11, 11, 23, 30))).toBe('2026-12-11')
    expect(todayIso(new Date(2026, 11, 11, 0, 5))).toBe('2026-12-11')
  })

  it('builds padded day strings', () => {
    expect(toIso(2026, 3, 5)).toBe('2026-03-05')
  })
})

describe('names', () => {
  it('writes a day in words', () => {
    expect(formatDay('2026-12-11')).toBe('Friday, December 11')
    expect(formatShortDay('2026-12-11')).toBe('Fri, Dec 11')
  })
})

describe('sorting events', () => {
  it('puts all-day events first on a day, then sorts by time, and keeps equal events in order', () => {
    const events = [
      { id: 'late', date: '2026-12-11', time: '18:00' },
      { id: 'next', date: '2026-12-12', time: null },
      { id: 'allday', date: '2026-12-11', time: null },
      { id: 'early', date: '2026-12-11', time: '07:15' },
      { id: 'twin-a', date: '2026-12-10', time: '10:00' },
      { id: 'twin-b', date: '2026-12-10', time: '10:00' }
    ]
    expect(sortEvents(events).map(e => e.id)).toEqual(['twin-a', 'twin-b', 'allday', 'early', 'late', 'next'])
  })

  it('does not change the list it is given', () => {
    const events = [{ id: 'b', date: '2026-12-12' }, { id: 'a', date: '2026-12-11' }]
    sortEvents(events)
    expect(events.map(e => e.id)).toEqual(['b', 'a'])
  })
})

describe('due days', () => {
  it('compares a day with today', async () => {
    const { dueStatus } = await import('@/utils/dates')
    expect(dueStatus('2026-12-10', '2026-12-11')).toBe('overdue')
    expect(dueStatus('2026-12-11', '2026-12-11')).toBe('today')
    expect(dueStatus('2026-12-12', '2026-12-11')).toBe('later')
    expect(dueStatus('2025-12-31', '2026-01-01')).toBe('overdue') // over a year end
    expect(dueStatus(null, '2026-12-11')).toBeNull()
    expect(dueStatus('', '2026-12-11')).toBeNull()
  })

  it('writes a month and a day', async () => {
    const { formatMonthDay } = await import('@/utils/dates')
    expect(formatMonthDay('2026-12-09')).toBe('Dec 9')
  })
})

describe('durations', () => {
  it('writes the length between two times', async () => {
    const { formatDuration, formatTimeRange } = await import('@/utils/dates')
    expect(formatDuration('09:00', '10:00')).toBe('1 h')
    expect(formatDuration('09:00', '09:45')).toBe('45 min')
    expect(formatDuration('09:15', '10:45')).toBe('1 h 30 min')
    expect(formatDuration('00:00', '23:59')).toBe('23 h 59 min')
    expect(formatTimeRange('09:00', '10:00')).toBe('09:00 to 10:00, 1 h')
    expect(formatTimeRange('09:00', null)).toBe('09:00')
    expect(formatTimeRange(null, null)).toBe('All day')
  })
})

describe('today and tomorrow', () => {
  it('names today and tomorrow, and nothing else', async () => {
    const { relativeDay } = await import('@/utils/dates')
    expect(relativeDay('2026-12-11', '2026-12-11')).toBe('Today')
    expect(relativeDay('2026-12-12', '2026-12-11')).toBe('Tomorrow')
    expect(relativeDay('2026-12-10', '2026-12-11')).toBe('')
    expect(relativeDay('2026-12-13', '2026-12-11')).toBe('')
    expect(relativeDay('2027-01-01', '2026-12-31')).toBe('Tomorrow') // over a year end
    expect(relativeDay('2024-02-29', '2024-02-28')).toBe('Tomorrow') // a leap day
  })

  it('puts the name before the day, in the long and the short form', async () => {
    const { formatDayRelative, formatShortDayRelative } = await import('@/utils/dates')
    expect(formatDayRelative('2026-12-11', '2026-12-11')).toBe('Today, Friday, December 11')
    expect(formatDayRelative('2026-12-12', '2026-12-11')).toBe('Tomorrow, Saturday, December 12')
    expect(formatDayRelative('2026-12-14', '2026-12-11')).toBe('Monday, December 14')
    expect(formatShortDayRelative('2026-12-11', '2026-12-11')).toBe('Today, Dec 11')
    expect(formatShortDayRelative('2026-12-12', '2026-12-11')).toBe('Tomorrow, Dec 12')
    expect(formatShortDayRelative('2026-12-14', '2026-12-11')).toBe('Mon, Dec 14')
  })
})
