import { Router } from 'express'
import { randomUUID } from 'crypto'
import { db } from './db.js'

// Saved web addresses. Only http and https are accepted, so a saved "javascript:" or "data:" link
// can never run when it is clicked. The address is stored the way the URL parser writes it.

const MAX_URL = 2000
const MAX_TITLE = 200
const MAX_NOTE = 5000
const MAX_COLLECTION = 60

/** Returns { value } with the cleaned address, or { error } with a message. */
export function checkUrl(input) {
  if (typeof input !== 'string' || !input.trim()) return { error: 'url is required' }
  const text = input.trim()
  if (text.length > MAX_URL) return { error: `url can have at most ${MAX_URL} characters` }
  if (/\s/.test(text)) return { error: 'url must not contain spaces' }

  let parsed
  try { parsed = new URL(text) } catch { return { error: 'url must be a full address like https://example.org' } }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return { error: 'url must start with http:// or https://' }
  if (!parsed.hostname) return { error: 'url needs a host name' }
  // user:password@host is how addresses are disguised, and a password has no place in a link
  if (parsed.username || parsed.password) return { error: 'url must not contain a user name or password' }
  return { value: parsed.href }
}

/** Returns the cleaned-up link, or { error } with a message for the user of the API. */
export function checkLink(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'the body must be an object' }

  const url = checkUrl(body.url)
  if (url.error) return url

  // A link without a title is shown under its host name
  const rawTitle = body.title ?? ''
  if (typeof rawTitle !== 'string') return { error: 'title must be text' }
  const title = rawTitle.trim() || new URL(url.value).hostname
  if (title.length > MAX_TITLE) return { error: `title can have at most ${MAX_TITLE} characters` }

  const note = body.note ?? ''
  if (typeof note !== 'string') return { error: 'note must be text' }
  if (note.length > MAX_NOTE) return { error: `note can have at most ${MAX_NOTE} characters` }

  const rawCollection = body.collection ?? ''
  if (typeof rawCollection !== 'string') return { error: 'collection must be text' }
  const collection = rawCollection.trim()
  if (collection.length > MAX_COLLECTION) return { error: `collection can have at most ${MAX_COLLECTION} characters` }

  return { value: { title, url: url.value, note, collection } }
}

export const linksRouter = Router()

linksRouter.get('/', (req, res) => {
  db.all('SELECT * FROM links ORDER BY created_at DESC, rowid DESC', [], (err, rows) => {
    if (err) return res.status(500).json(err)
    res.json(rows)
  })
})

linksRouter.post('/', (req, res) => {
  const result = checkLink(req.body)
  if (result.error) return res.status(400).json({ error: result.error })

  const id = randomUUID()
  const { title, url, note, collection } = result.value
  db.run(
    'INSERT INTO links (id, title, url, note, collection) VALUES (?, ?, ?, ?, ?)',
    [id, title, url, note, collection],
    (err) => {
      if (err) return res.status(500).json(err)
      db.get('SELECT * FROM links WHERE id = ?', [id], (err, row) => {
        if (err) return res.status(500).json(err)
        res.json(row)
      })
    }
  )
})

linksRouter.put('/:id', (req, res) => {
  const result = checkLink(req.body)
  if (result.error) return res.status(400).json({ error: result.error })

  const { title, url, note, collection } = result.value
  db.run(
    'UPDATE links SET title = ?, url = ?, note = ?, collection = ? WHERE id = ?',
    [title, url, note, collection, req.params.id],
    (err) => {
      if (err) return res.status(500).json(err)
      res.json({ success: true })
    }
  )
})

linksRouter.delete('/:id', (req, res) => {
  db.run('DELETE FROM links WHERE id = ?', [req.params.id], (err) => {
    if (err) return res.status(500).json(err)
    res.json({ success: true })
  })
})
