import { Router } from 'express'
import { randomUUID } from 'crypto'
import { db } from './db.js'

// The calendar's events. A date is a plain "YYYY-MM-DD" string and a time a plain "HH:MM" string,
// never a timestamp, so no time zone can move an event to another day.

const MAX_TITLE = 200
const MAX_NOTE = 5000

/** True for a date that exists: "2026-02-29" and "2026-13-01" are rejected, "2028-02-29" is fine. */
export function isRealDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false
  const [year, month, day] = match.slice(1).map(Number)
  if (year < 1 || month < 1 || month > 12 || day < 1) return false
  const daysInMonth = [31, year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28,
    31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]
  return day <= daysInMonth
}

const isRealTime = (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value)

/** Returns the cleaned-up event, or { error } with a message for the user of the API. */
export function checkEvent(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'the body must be an object' }

  const title = typeof body.title === 'string' ? body.title.trim() : ''
  if (!title) return { error: 'title is required' }
  if (title.length > MAX_TITLE) return { error: `title can have at most ${MAX_TITLE} characters` }

  if (typeof body.date !== 'string' || !isRealDate(body.date)) {
    return { error: 'date must be a real date like 2026-12-11' }
  }

  // No time means "all day". An empty string from a cleared form field counts as no time.
  const time = body.time === undefined || body.time === null || body.time === '' ? null : body.time
  if (time !== null && (typeof time !== 'string' || !isRealTime(time))) {
    return { error: 'time must look like 09:30, or be left out' }
  }

  // An end time needs a start time and has to come after it. The event ends on the same day.
  const endTime = body.end_time === undefined || body.end_time === null || body.end_time === '' ? null : body.end_time
  if (endTime !== null) {
    if (typeof endTime !== 'string' || !isRealTime(endTime)) return { error: 'end_time must look like 10:30, or be left out' }
    if (time === null) return { error: 'end_time needs a time' }
    if (endTime <= time) return { error: 'end_time must be after time' }
  }

  const note = body.note ?? ''
  if (typeof note !== 'string') return { error: 'note must be text' }
  if (note.length > MAX_NOTE) return { error: `note can have at most ${MAX_NOTE} characters` }

  return { value: { title, date: body.date, time, end_time: endTime, note } }
}

export const eventsRouter = Router()

// All-day events come first within a day (NULL sorts first), then by time. rowid breaks ties.
eventsRouter.get('/', (req, res) => {
  db.all('SELECT * FROM events ORDER BY date, time, rowid', [], (err, rows) => {
    if (err) return res.status(500).json(err)
    res.json(rows)
  })
})

eventsRouter.post('/', (req, res) => {
  const result = checkEvent(req.body)
  if (result.error) return res.status(400).json({ error: result.error })

  const id = randomUUID()
  const { title, date, time, end_time, note } = result.value
  db.run(
    'INSERT INTO events (id, title, date, time, end_time, note) VALUES (?, ?, ?, ?, ?, ?)',
    [id, title, date, time, end_time, note],
    (err) => {
      if (err) return res.status(500).json(err)
      db.get('SELECT * FROM events WHERE id = ?', [id], (err, row) => {
        if (err) return res.status(500).json(err)
        res.json(row)
      })
    }
  )
})

eventsRouter.put('/:id', (req, res) => {
  const result = checkEvent(req.body)
  if (result.error) return res.status(400).json({ error: result.error })

  const { title, date, time, end_time, note } = result.value
  db.run(
    'UPDATE events SET title = ?, date = ?, time = ?, end_time = ?, note = ? WHERE id = ?',
    [title, date, time, end_time, note, req.params.id],
    (err) => {
      if (err) return res.status(500).json(err)
      res.json({ success: true })
    }
  )
})

eventsRouter.delete('/:id', (req, res) => {
  db.run('DELETE FROM events WHERE id = ?', [req.params.id], (err) => {
    if (err) return res.status(500).json(err)
    res.json({ success: true })
  })
})
