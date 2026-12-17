// Express app with the REST routes for entries, drawings, todos, snippets, events and links, and for the settings.
// Every collection offers the same GET / POST / PUT / DELETE routes, see the endpoint table in the README.
// server.js starts it; tests import it directly and listen on a random port.
import express from 'express'
import cors from 'cors'
import { db } from './db.js'
import { randomUUID } from 'crypto'
import { settingsRouter } from './settings.js'
import { eventsRouter, isRealDate } from './events.js'
import { linksRouter } from './links.js'
import { checkBody, updated, MAX_TITLE, MAX_TEXT } from './validate.js'

export const app = express()

// The frontend runs on another port during development, so cross-origin requests must be allowed
app.use(cors())

// Drawings arrive as PNG data URLs, which exceed the default 100 kb body limit
app.use(express.json({ limit: '10mb' }))

app.use('/settings', settingsRouter)
app.use('/events', eventsRouter)
app.use('/links', linksRouter)

// created_at only has second precision, so rowid breaks the tie. Without it, items created within
// the same second could come back in any order.
app.get('/entries', (req, res) => {
  db.all('SELECT * FROM entries ORDER BY created_at DESC, rowid DESC', [], (err, rows) => {
    if (err) return res.status(500).json(err)
    res.json(rows)
  })
})

app.post('/entries', (req, res) => {
  const problem = checkBody(req.body, { title: 'required', content: 'optional', mode: 'optional' }, { title: MAX_TITLE, content: MAX_TEXT })
  if (problem) return res.status(400).json({ error: problem })
  const id = randomUUID()
  const { title, content, mode } = req.body
  db.run(
    'INSERT INTO entries (id, title, content, mode) VALUES (?, ?, ?, ?)',
    [id, title, content ?? '', mode ?? 'richtext'],
    (err) => {
      if (err) return res.status(500).json(err)
      db.get('SELECT * FROM entries WHERE id = ?', [id], (err, row) => {
        if (err) return res.status(500).json(err)
        res.json(row)
      })
    }
  )
})

app.put('/entries/:id', (req, res) => {
  const problem = checkBody(req.body, { title: 'required', content: 'required', mode: 'optional' }, { title: MAX_TITLE, content: MAX_TEXT })
  if (problem) return res.status(400).json({ error: problem })
  db.run(
    'UPDATE entries SET title = ?, content = ?, mode = ? WHERE id = ?',
    [req.body.title, req.body.content, req.body.mode ?? 'richtext', req.params.id],
    function (err) { updated(res, err, this) }
  )
})

app.delete('/entries/:id', (req, res) => {
  db.run('DELETE FROM entries WHERE id = ?', [req.params.id], (err) => {
    if (err) return res.status(500).json(err)
    res.json({ success: true })
  })
})

app.get('/drawings', (req, res) => {
  db.all('SELECT * FROM drawings ORDER BY created_at DESC, rowid DESC', [], (err, rows) => {
    if (err) return res.status(500).json(err)
    res.json(rows)
  })
})

app.post('/drawings', (req, res) => {
  const problem = checkBody(req.body, { title: 'required', data: 'optional' }, { title: MAX_TITLE })
  if (problem) return res.status(400).json({ error: problem })
  const id = randomUUID()
  const { title, data } = req.body
  db.run(
    'INSERT INTO drawings (id, title, data) VALUES (?, ?, ?)',
    [id, title, data ?? ''],
    (err) => {
      if (err) return res.status(500).json(err)
      db.get('SELECT * FROM drawings WHERE id = ?', [id], (err, row) => {
        if (err) return res.status(500).json(err)
        res.json(row)
      })
    }
  )
})

app.put('/drawings/:id', (req, res) => {
  const problem = checkBody(req.body, { title: 'required', data: 'required' }, { title: MAX_TITLE })
  if (problem) return res.status(400).json({ error: problem })
  db.run(
    'UPDATE drawings SET title = ?, data = ? WHERE id = ?',
    [req.body.title, req.body.data, req.params.id],
    function (err) { updated(res, err, this) }
  )
})

app.delete('/drawings/:id', (req, res) => {
  db.run('DELETE FROM drawings WHERE id = ?', [req.params.id], (err) => {
    if (err) return res.status(500).json(err)
    res.json({ success: true })
  })
})

app.get('/todos', (req, res) => {
  db.all('SELECT * FROM todos ORDER BY created_at DESC, rowid DESC', [], (err, rows) => {
    if (err) return res.status(500).json(err)
    res.json(rows)
  })
})

// The due date is optional. A missing, null or empty value means no date, anything else must be a real day.
// Returns { value } with a day or null, or { error }.
function checkDue(due) {
  if (due === undefined || due === null || due === '') return { value: null }
  if (typeof due !== 'string' || !isRealDate(due)) return { error: 'due must be a real date like 2026-12-11, or left out' }
  return { value: due }
}

app.post('/todos', (req, res) => {
  const problem = checkBody(req.body, { title: 'required' }, { title: MAX_TITLE })
  if (problem) return res.status(400).json({ error: problem })
  const id = randomUUID()
  const { title } = req.body
  const due = checkDue(req.body.due)
  if (due.error) return res.status(400).json({ error: due.error })
  db.run(
    'INSERT INTO todos (id, title, due) VALUES (?, ?, ?)',
    [id, title, due.value],
    (err) => {
      if (err) return res.status(500).json(err)
      db.get('SELECT * FROM todos WHERE id = ?', [id], (err, row) => {
        if (err) return res.status(500).json(err)
        res.json(row)
      })
    }
  )
})

app.put('/todos/:id', (req, res) => {
  const problem = checkBody(req.body, { title: 'required', done: 'optional' }, { title: MAX_TITLE })
  if (problem) return res.status(400).json({ error: problem })
  const due = checkDue(req.body.due)
  if (due.error) return res.status(400).json({ error: due.error })
  db.run(
    'UPDATE todos SET title = ?, done = ?, due = ? WHERE id = ?',
    [req.body.title, req.body.done ? 1 : 0, due.value, req.params.id],
    function (err) { updated(res, err, this) }
  )
})

app.delete('/todos/:id', (req, res) => {
  db.run('DELETE FROM todos WHERE id = ?', [req.params.id], (err) => {
    if (err) return res.status(500).json(err)
    res.json({ success: true })
  })
})

app.get('/snippets', (req, res) => {
  db.all('SELECT * FROM snippets ORDER BY created_at DESC, rowid DESC', [], (err, rows) => {
    if (err) return res.status(500).json(err)
    res.json(rows)
  })
})

app.post('/snippets', (req, res) => {
  const problem = checkBody(req.body, { title: 'required', code: 'optional', language: 'optional' }, { title: MAX_TITLE, code: MAX_TEXT })
  if (problem) return res.status(400).json({ error: problem })
  const id = randomUUID()
  const { title, code, language } = req.body
  db.run(
    'INSERT INTO snippets (id, title, code, language) VALUES (?, ?, ?, ?)',
    [id, title, code ?? '', language ?? 'javascript'],
    (err) => {
      if (err) return res.status(500).json(err)
      db.get('SELECT * FROM snippets WHERE id = ?', [id], (err, row) => {
        if (err) return res.status(500).json(err)
        res.json(row)
      })
    }
  )
})

app.put('/snippets/:id', (req, res) => {
  const problem = checkBody(req.body, { title: 'required', code: 'required', language: 'optional' }, { title: MAX_TITLE, code: MAX_TEXT })
  if (problem) return res.status(400).json({ error: problem })
  db.run(
    'UPDATE snippets SET title = ?, code = ?, language = ? WHERE id = ?',
    [req.body.title, req.body.code, req.body.language ?? 'javascript', req.params.id],
    function (err) { updated(res, err, this) }
  )
})

app.delete('/snippets/:id', (req, res) => {
  db.run('DELETE FROM snippets WHERE id = ?', [req.params.id], (err) => {
    if (err) return res.status(500).json(err)
    res.json({ success: true })
  })
})
