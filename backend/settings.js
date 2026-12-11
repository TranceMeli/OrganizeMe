import { Router } from 'express'
import { db } from './db.js'

// Which tools a diary shows, in which order, and whether the welcome page has been seen.
// The backend checks the shape of this data, not the names of the tools: the tools live in the
// frontend, so a new tool needs no change here.

const MAX_TOOLS = 50
const MAX_ID_LENGTH = 40

const isId = (value) => typeof value === 'string' && value.length > 0 && value.length <= MAX_ID_LENGTH

function idList(value, name) {
  if (!Array.isArray(value)) return `${name} must be a list`
  if (value.length > MAX_TOOLS) return `${name} can have at most ${MAX_TOOLS} entries`
  if (!value.every(isId)) return `${name} must contain tool ids of 1 to ${MAX_ID_LENGTH} characters`
  if (new Set(value).size !== value.length) return `${name} must not repeat a tool`
  return null
}

/** Returns the cleaned-up value, or { error } with a message for the user of the API. */
export function checkTools(tools) {
  if (!tools || typeof tools !== 'object' || Array.isArray(tools)) return { error: 'tools must be an object' }

  const problem = idList(tools.order, 'order') || idList(tools.enabled, 'enabled')
    || (tools.seen === undefined ? null : idList(tools.seen, 'seen'))
  if (problem) return { error: problem }

  if (tools.enabled.length === 0) return { error: 'at least one tool must be enabled' }
  if (!tools.enabled.every(id => tools.order.includes(id))) return { error: 'enabled must only contain tools from order' }
  if (typeof tools.welcomed !== 'boolean') return { error: 'welcomed must be true or false' }

  const extra = Object.keys(tools).filter(key => !['order', 'enabled', 'seen', 'welcomed'].includes(key))
  if (extra.length) return { error: `unknown setting: ${extra.join(', ')}` }

  return { value: { order: tools.order, enabled: tools.enabled, seen: tools.seen ?? [], welcomed: tools.welcomed } }
}

const KNOWN_KEYS = { tools: checkTools }

export const settingsRouter = Router()

settingsRouter.get('/', (req, res) => {
  db.all('SELECT key, value FROM settings', [], (err, rows) => {
    if (err) return res.status(500).json(err)
    res.json(Object.fromEntries(rows.map(row => [row.key, JSON.parse(row.value)])))
  })
})

settingsRouter.put('/', (req, res) => {
  const body = req.body
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ error: 'the body must be an object' })
  }

  const entries = Object.entries(body)
  if (entries.length === 0) return res.status(400).json({ error: 'nothing to save' })

  const cleaned = []
  for (const [key, value] of entries) {
    if (!KNOWN_KEYS[key]) return res.status(400).json({ error: `unknown setting: ${key}` })
    const result = KNOWN_KEYS[key](value)
    if (result.error) return res.status(400).json({ error: result.error })
    cleaned.push([key, JSON.stringify(result.value)])
  }

  // One statement for all keys, so either everything is saved or nothing is
  const placeholders = cleaned.map(() => '(?, ?)').join(', ')
  db.run(
    `INSERT INTO settings (key, value) VALUES ${placeholders}
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    cleaned.flat(),
    (err) => {
      if (err) return res.status(500).json(err)
      res.json({ success: true })
    }
  )
})

// Back to a new diary: the next start shows the welcome page again. Content is not touched.
settingsRouter.delete('/', (req, res) => {
  db.run('DELETE FROM settings', [], (err) => {
    if (err) return res.status(500).json(err)
    res.json({ success: true })
  })
})
