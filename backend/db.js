import sqlite3 from 'sqlite3'
import { fileURLToPath } from 'node:url'

// DB_PATH overrides the location, e.g. for demo data. The default sits next to this file,
// so the database is found no matter which directory the server is started from.
const location = process.env.DB_PATH || fileURLToPath(new URL('./entries.db', import.meta.url))

// With a callback, sqlite3 reports a failed open here. Without one it throws an uncaught error
// event, which would crash the process with a stack trace before initDb() can report it.
let reportOpen
const opened = new Promise((resolve, reject) => {
  reportOpen = (err) => (err ? reject(err) : resolve())
})
opened.catch(() => {}) // initDb() handles the failure; this only prevents an unhandled rejection

export const db = new sqlite3.Database(location, reportOpen)

const run = (sql, params = []) =>
  new Promise((resolve, reject) => db.run(sql, params, (err) => (err ? reject(err) : resolve())))

const get = (sql, params = []) =>
  new Promise((resolve, reject) => db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row))))

// The four tools every diary had before the choice of tools existed. A diary that already holds
// data gets exactly these, so an update never hides something its owner was using.
const ORIGINAL_TOOLS = ['notebook', 'drawing', 'todo', 'code']

/**
 * Diaries from before the choice of tools have data but no settings. Without this step they
 * would look like a new diary and be sent to the welcome page. An empty database gets nothing,
 * which is what makes the welcome page appear.
 */
async function giveExistingDiariesTheirTools() {
  if (await get(`SELECT 1 AS found FROM settings WHERE key = 'tools'`)) return

  const { rows } = await get(`
    SELECT (SELECT COUNT(*) FROM entries) + (SELECT COUNT(*) FROM drawings)
         + (SELECT COUNT(*) FROM todos) + (SELECT COUNT(*) FROM snippets) AS rows
  `)
  if (rows === 0) return

  const tools = { order: ORIGINAL_TOOLS, enabled: ORIGINAL_TOOLS, seen: ORIGINAL_TOOLS, welcomed: true }
  await run(`INSERT INTO settings (key, value) VALUES ('tools', ?)`, [JSON.stringify(tools)])
}

export async function initDb() {
  await opened

  await run(`
    CREATE TABLE IF NOT EXISTS entries (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      mode TEXT DEFAULT 'richtext',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `)

  // Databases created before Markdown support have no mode column.
  // SQLite has no ADD COLUMN IF NOT EXISTS; the error just means the column is there.
  await run(`ALTER TABLE entries ADD COLUMN mode TEXT DEFAULT 'richtext'`).catch(() => {})

  await run(`
    CREATE TABLE IF NOT EXISTS drawings (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      data TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `)

  await run(`
    CREATE TABLE IF NOT EXISTS todos (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      done INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `)

  // Databases from before due dates have no due column. "YYYY-MM-DD" text, or NULL for no date.
  await run(`ALTER TABLE todos ADD COLUMN due TEXT`).catch(() => {})

  await run(`
    CREATE TABLE IF NOT EXISTS snippets (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      code TEXT,
      language TEXT DEFAULT 'javascript',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `)

  // date is "YYYY-MM-DD" and time "HH:MM" (or NULL for an all-day event), both plain text on purpose:
  // text sorts correctly and no time zone can shift an event to another day
  await run(`
    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      date TEXT NOT NULL,
      time TEXT,
      note TEXT NOT NULL DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `)

  await run(`
    CREATE TABLE IF NOT EXISTS links (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      collection TEXT NOT NULL DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `)

  // Databases from before end times have no end_time column. "HH:MM" or NULL.
  await run(`ALTER TABLE events ADD COLUMN end_time TEXT`).catch(() => {})

  // One row per setting, the value is JSON
  await run(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `)

  await giveExistingDiariesTheirTools()
}

// Write-ahead logging lets reads continue while a write is in progress
db.run('PRAGMA journal_mode = WAL', () => {}) // a failed open is reported by initDb()
