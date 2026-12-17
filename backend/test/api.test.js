import { test, before, after, describe } from 'node:test'
import assert from 'node:assert/strict'

// The database module reads DB_PATH when it is imported, so set it first.
// An in-memory database keeps the tests away from the real entries.db.
process.env.DB_PATH = ':memory:'

const { app } = await import('../app.js')
const { initDb } = await import('../db.js')

let server
let base

before(async () => {
  await initDb()
  server = app.listen(0)
  await new Promise(resolve => server.once('listening', resolve))
  base = `http://localhost:${server.address().port}`
})

after(() => new Promise(resolve => server.close(resolve)))

async function call(method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  })
  const text = await res.text()
  return { status: res.status, headers: res.headers, body: text ? safeJson(text) : null }
}

function safeJson(text) {
  try { return JSON.parse(text) } catch { return text }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

describe('database setup', () => {
  test('initDb can run again without failing', async () => {
    await assert.doesNotReject(initDb())
  })
})

describe('entries', () => {
  test('creates an entry with a generated id and the rich text mode by default', async () => {
    const res = await call('POST', '/entries', { title: 'First', content: '<p>Hi</p>' })
    assert.equal(res.status, 200)
    assert.match(res.body.id, UUID)
    assert.equal(res.body.title, 'First')
    assert.equal(res.body.content, '<p>Hi</p>')
    assert.equal(res.body.mode, 'richtext')
    assert.ok(res.body.created_at)
  })

  test('keeps the markdown mode it was created with', async () => {
    const res = await call('POST', '/entries', { title: 'MD', content: '# Heading', mode: 'markdown' })
    assert.equal(res.body.mode, 'markdown')
  })

  test('lists created entries', async () => {
    const created = await call('POST', '/entries', { title: 'Listed', content: 'x' })
    const list = await call('GET', '/entries')
    assert.equal(list.status, 200)
    assert.ok(Array.isArray(list.body))
    assert.ok(list.body.some(e => e.id === created.body.id))
  })

  test('updates title, content and mode', async () => {
    const { body: entry } = await call('POST', '/entries', { title: 'Old', content: 'old' })
    const put = await call('PUT', `/entries/${entry.id}`, { title: 'New', content: '# new', mode: 'markdown' })
    assert.deepEqual(put.body, { success: true })

    const stored = (await call('GET', '/entries')).body.find(e => e.id === entry.id)
    assert.equal(stored.title, 'New')
    assert.equal(stored.content, '# new')
    assert.equal(stored.mode, 'markdown')
  })

  test('falls back to rich text when an update does not send a mode', async () => {
    const { body: entry } = await call('POST', '/entries', { title: 'T', content: 'c', mode: 'markdown' })
    await call('PUT', `/entries/${entry.id}`, { title: 'T', content: 'c' })
    const stored = (await call('GET', '/entries')).body.find(e => e.id === entry.id)
    assert.equal(stored.mode, 'richtext')
  })

  test('deletes an entry', async () => {
    const { body: entry } = await call('POST', '/entries', { title: 'Gone', content: 'x' })
    const del = await call('DELETE', `/entries/${entry.id}`)
    assert.deepEqual(del.body, { success: true })
    const list = (await call('GET', '/entries')).body
    assert.ok(!list.some(e => e.id === entry.id))
  })

  test('rejects an entry without a title', async () => {
    const res = await call('POST', '/entries', { content: 'no title' })
    assert.ok(res.status >= 400)
  })
})

describe('drawings', () => {
  test('creates a drawing and defaults the image data to an empty string', async () => {
    const res = await call('POST', '/drawings', { title: 'Sketch' })
    assert.equal(res.status, 200)
    assert.equal(res.body.title, 'Sketch')
    assert.equal(res.body.data, '')
  })

  test('stores and updates PNG data URLs', async () => {
    const { body: drawing } = await call('POST', '/drawings', { title: 'Art' })
    const png = 'data:image/png;base64,iVBORw0KGgo='
    await call('PUT', `/drawings/${drawing.id}`, { title: 'Art v2', data: png })
    const stored = (await call('GET', '/drawings')).body.find(d => d.id === drawing.id)
    assert.equal(stored.title, 'Art v2')
    assert.equal(stored.data, png)
  })

  test('accepts a large drawing of about 2 MB', async () => {
    const big = 'data:image/png;base64,' + 'A'.repeat(2 * 1024 * 1024)
    const res = await call('POST', '/drawings', { title: 'Big', data: big })
    assert.equal(res.status, 200)
    assert.equal(res.body.data.length, big.length)
  })

  test('rejects a body above the 10 MB limit', async () => {
    const tooBig = 'A'.repeat(11 * 1024 * 1024)
    const res = await call('POST', '/drawings', { title: 'Huge', data: tooBig })
    assert.equal(res.status, 413)
  })

  test('deletes a drawing', async () => {
    const { body: drawing } = await call('POST', '/drawings', { title: 'Temp' })
    await call('DELETE', `/drawings/${drawing.id}`)
    assert.ok(!(await call('GET', '/drawings')).body.some(d => d.id === drawing.id))
  })
})

describe('todos', () => {
  test('creates an open todo', async () => {
    const res = await call('POST', '/todos', { title: 'Water the plants' })
    assert.equal(res.body.title, 'Water the plants')
    assert.equal(res.body.done, 0)
  })

  test('stores the done flag as 1 and 0', async () => {
    const { body: todo } = await call('POST', '/todos', { title: 'Toggle me' })

    await call('PUT', `/todos/${todo.id}`, { title: 'Toggle me', done: true })
    let stored = (await call('GET', '/todos')).body.find(t => t.id === todo.id)
    assert.equal(stored.done, 1)

    await call('PUT', `/todos/${todo.id}`, { title: 'Toggle me', done: false })
    stored = (await call('GET', '/todos')).body.find(t => t.id === todo.id)
    assert.equal(stored.done, 0)
  })

  test('renames a todo', async () => {
    const { body: todo } = await call('POST', '/todos', { title: 'Before' })
    await call('PUT', `/todos/${todo.id}`, { title: 'After', done: false })
    const stored = (await call('GET', '/todos')).body.find(t => t.id === todo.id)
    assert.equal(stored.title, 'After')
  })

  test('deletes a todo', async () => {
    const { body: todo } = await call('POST', '/todos', { title: 'Remove' })
    await call('DELETE', `/todos/${todo.id}`)
    assert.ok(!(await call('GET', '/todos')).body.some(t => t.id === todo.id))
  })

  test('rejects a todo without a title', async () => {
    const res = await call('POST', '/todos', {})
    assert.ok(res.status >= 400)
  })

  describe('due dates', () => {
    test('a todo has no due date unless it is given one', async () => {
      const res = await call('POST', '/todos', { title: 'Someday' })
      assert.equal(res.body.due, null)
    })

    test('stores a due date on create, changes it and clears it', async () => {
      const { body: todo } = await call('POST', '/todos', { title: 'Pay rent', due: '2026-12-31' })
      assert.equal(todo.due, '2026-12-31')

      await call('PUT', `/todos/${todo.id}`, { title: 'Pay rent', done: false, due: '2027-01-02' })
      let stored = (await call('GET', '/todos')).body.find(t => t.id === todo.id)
      assert.equal(stored.due, '2027-01-02')

      await call('PUT', `/todos/${todo.id}`, { title: 'Pay rent', done: false, due: null })
      stored = (await call('GET', '/todos')).body.find(t => t.id === todo.id)
      assert.equal(stored.due, null)
    })

    test('an empty string means no date', async () => {
      const res = await call('POST', '/todos', { title: 'x', due: '' })
      assert.equal(res.body.due, null)
    })

    test('accepts the 29th of February in a leap year', async () => {
      assert.equal((await call('POST', '/todos', { title: 'x', due: '2028-02-29' })).status, 200)
    })

    for (const [name, due] of [
      ['a date in the wrong format', '31.12.2026'],
      ['a date with a time', '2026-12-31T10:00:00Z'],
      ['the 30th of February', '2026-02-30'],
      ['a month 13', '2026-13-01'],
      ['a number', 20261231]
    ]) {
      test(`rejects ${name}, on create and on update, and keeps the todo as it was`, async () => {
        const { body: todo } = await call('POST', '/todos', { title: 'Keep', due: '2026-12-01' })
        assert.equal((await call('POST', '/todos', { title: 'bad', due })).status, 400)

        const put = await call('PUT', `/todos/${todo.id}`, { title: 'Changed', done: false, due })
        assert.equal(put.status, 400)
        assert.match(put.body.error, /due/)
        const stored = (await call('GET', '/todos')).body.find(t => t.id === todo.id)
        assert.deepEqual([stored.title, stored.due], ['Keep', '2026-12-01'])
      })
    }
  })
})

describe('snippets', () => {
  test('defaults to empty code and the javascript language', async () => {
    const res = await call('POST', '/snippets', { title: 'Empty' })
    assert.equal(res.body.code, '')
    assert.equal(res.body.language, 'javascript')
  })

  test('stores code and language and updates them', async () => {
    const { body: snippet } = await call('POST', '/snippets', { title: 'Fib', code: 'let a', language: 'typescript' })
    assert.equal(snippet.language, 'typescript')

    await call('PUT', `/snippets/${snippet.id}`, { title: 'Fib', code: 'let b', language: 'python' })
    const stored = (await call('GET', '/snippets')).body.find(s => s.id === snippet.id)
    assert.equal(stored.code, 'let b')
    assert.equal(stored.language, 'python')
  })

  test('keeps multi-line code and unicode intact', async () => {
    const code = 'const π = 3.14\nconsole.log("héllo")\n'
    const { body: snippet } = await call('POST', '/snippets', { title: 'Unicode', code })
    const stored = (await call('GET', '/snippets')).body.find(s => s.id === snippet.id)
    assert.equal(stored.code, code)
  })

  test('deletes a snippet', async () => {
    const { body: snippet } = await call('POST', '/snippets', { title: 'Bin' })
    await call('DELETE', `/snippets/${snippet.id}`)
    assert.ok(!(await call('GET', '/snippets')).body.some(s => s.id === snippet.id))
  })
})

describe('ordering', () => {
  for (const [collection, body] of [
    ['entries', (i) => ({ title: `Entry ${i}`, content: 'x' })],
    ['drawings', (i) => ({ title: `Drawing ${i}` })],
    ['todos', (i) => ({ title: `Todo ${i}` })],
    ['snippets', (i) => ({ title: `Snippet ${i}` })]
  ]) {
    test(`lists ${collection} newest first, even when created within the same second`, async () => {
      const created = []
      for (let i = 0; i < 5; i++) created.push((await call('POST', `/${collection}`, body(i))).body.id)

      const listed = (await call('GET', `/${collection}`)).body.map(item => item.id)
      const mine = listed.filter(id => created.includes(id))
      assert.deepEqual(mine, [...created].reverse())
    })
  }
})

describe('http behaviour', () => {
  test('answers cross-origin requests so the frontend on another port can call it', async () => {
    const res = await fetch(`${base}/todos`, { headers: { Origin: 'http://localhost:5173' } })
    assert.equal(res.headers.get('access-control-allow-origin'), '*')
  })

  test('gives every created item a different id', async () => {
    const a = await call('POST', '/todos', { title: 'a' })
    const b = await call('POST', '/todos', { title: 'b' })
    assert.notEqual(a.body.id, b.body.id)
  })

  test('uses parameters instead of string building, so quotes in titles are safe', async () => {
    const title = `Robert'); DROP TABLE todos;--`
    const { body: todo } = await call('POST', '/todos', { title })
    assert.equal(todo.title, title)
    assert.equal((await call('GET', '/todos')).status, 200)
  })

  test('returns 404 for an unknown route', async () => {
    const res = await call('GET', '/nothing-here')
    assert.equal(res.status, 404)
  })
})

describe('items that do not exist', () => {
  // Updating an id that is not there answers 404, so an edit is never lost silently (for example
  // when the item was deleted in another tab). Deleting is allowed to repeat, so that a second
  // click or a retry does no harm.
  const bodies = {
    entries: { title: 'ghost', content: '', mode: 'richtext' },
    drawings: { title: 'ghost', data: '' },
    todos: { title: 'ghost', done: false },
    snippets: { title: 'ghost', code: '', language: 'javascript' },
    events: { title: 'ghost', date: '2026-12-11' },
    links: { title: 'ghost', url: 'https://example.org/' }
  }

  for (const [collection, body] of Object.entries(bodies)) {
    test(`answers 404 when updating an unknown id in ${collection}, and creates nothing`, async () => {
      const before = (await call('GET', `/${collection}`)).body.length
      const res = await call('PUT', `/${collection}/does-not-exist`, body)

      assert.equal(res.status, 404)
      assert.equal(res.body.error, 'not found')
      assert.equal((await call('GET', `/${collection}`)).body.length, before)
    })

    test(`answers success when deleting an unknown id in ${collection}`, async () => {
      const res = await call('DELETE', `/${collection}/does-not-exist`)
      assert.equal(res.status, 200)
      assert.deepEqual(res.body, { success: true })
    })
  }

  test('deleting the same item twice is harmless', async () => {
    const { body: todo } = await call('POST', '/todos', { title: 'Twice' })
    await call('DELETE', `/todos/${todo.id}`)
    const second = await call('DELETE', `/todos/${todo.id}`)
    assert.equal(second.status, 200)
  })
})

describe('input of the older routes', () => {
  const cases = [
    ['entries', { title: 'T', content: 'C', mode: 'markdown' }],
    ['drawings', { title: 'T', data: 'D' }],
    ['todos', { title: 'T', done: false }],
    ['snippets', { title: 'T', code: 'C', language: 'javascript' }]
  ]

  for (const [collection, good] of cases) {
    test(`${collection}: rejects a missing title, a title that is not text and a body that is not an object`, async () => {
      const before = (await call('GET', `/${collection}`)).body.length
      const { title, ...withoutTitle } = good
      for (const body of [withoutTitle, { ...good, title: 42 }, { ...good, title: null }, { ...good, title: { a: 1 } }]) {
        const res = await call('POST', `/${collection}`, body)
        assert.equal(res.status, 400, JSON.stringify(body))
        assert.match(res.body.error, /title/)
      }
      assert.equal((await call('POST', `/${collection}`, [1, 2])).status, 400)
      assert.equal((await call('GET', `/${collection}`)).body.length, before)
    })

    test(`${collection}: an empty title is allowed, the app shows it as Untitled`, async () => {
      const res = await call('POST', `/${collection}`, { ...good, title: '' })
      assert.equal(res.status, 200)
      assert.equal(res.body.title, '')
    })

    test(`${collection}: an update with bad input answers 400 and leaves the item as it was`, async () => {
      const { body: item } = await call('POST', `/${collection}`, good)
      const res = await call('PUT', `/${collection}/${item.id}`, { ...good, title: 42 })
      assert.equal(res.status, 400)
      const now = (await call('GET', `/${collection}`)).body.find(i => i.id === item.id)
      assert.equal(now.title, 'T')
    })
  }

  test('entries and snippets: a text field that is not text is rejected', async () => {
    assert.equal((await call('POST', '/entries', { title: 'T', content: 5 })).status, 400)
    assert.equal((await call('POST', '/entries', { title: 'T', mode: ['x'] })).status, 400)
    assert.equal((await call('POST', '/drawings', { title: 'T', data: 5 })).status, 400)
    assert.equal((await call('POST', '/snippets', { title: 'T', code: 5 })).status, 400)
    assert.equal((await call('POST', '/snippets', { title: 'T', language: 5 })).status, 400)
  })

  test('an update needs the text, so that it can not wipe an item by leaving it out', async () => {
    const { body: entry } = await call('POST', '/entries', { title: 'Keep', content: 'precious' })
    assert.equal((await call('PUT', `/entries/${entry.id}`, { title: 'Keep' })).status, 400)
    const now = (await call('GET', '/entries')).body.find(i => i.id === entry.id)
    assert.equal(now.content, 'precious')
  })

  test('todos: done must be true or false', async () => {
    const { body: todo } = await call('POST', '/todos', { title: 'T' })
    assert.equal((await call('PUT', `/todos/${todo.id}`, { title: 'T', done: 'yes' })).status, 400)
    assert.equal((await call('PUT', `/todos/${todo.id}`, { title: 'T', done: true })).status, 200)
    assert.equal((await call('PUT', `/todos/${todo.id}`, { title: 'T', done: 0 })).status, 200)
  })

  test('answers 400 for text that is not JSON', async () => {
    const res = await fetch(`${base}/todos`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{not json' })
    assert.equal(res.status, 400)
  })
})

describe('settings', () => {
  const tools = (extra = {}) => ({
    order: ['notebook', 'drawing', 'todo', 'code'],
    enabled: ['notebook', 'todo'],
    seen: ['notebook', 'drawing', 'todo', 'code'],
    welcomed: true,
    ...extra
  })

  // The first test relies on a diary that has not saved settings yet
  test('starts without any settings', async () => {
    const res = await call('GET', '/settings')
    assert.equal(res.status, 200)
    assert.deepEqual(res.body, {})
  })

  test('saves the tools and returns them', async () => {
    const put = await call('PUT', '/settings', { tools: tools() })
    assert.deepEqual(put.body, { success: true })

    const res = await call('GET', '/settings')
    assert.deepEqual(res.body, { tools: tools() })
  })

  test('replaces the previous choice instead of adding to it', async () => {
    await call('PUT', '/settings', { tools: tools() })
    await call('PUT', '/settings', { tools: tools({ enabled: ['code'] }) })

    const { body } = await call('GET', '/settings')
    assert.deepEqual(body.tools.enabled, ['code'])
  })

  test('keeps the order the user chose', async () => {
    const order = ['code', 'todo', 'drawing', 'notebook']
    await call('PUT', '/settings', { tools: tools({ order, enabled: order }) })
    assert.deepEqual((await call('GET', '/settings')).body.tools.order, order)
  })

  test('does not need to know the tools, so a tool of a later version is accepted', async () => {
    const order = ['notebook', 'calendar', 'links']
    const res = await call('PUT', '/settings', { tools: tools({ order, enabled: order, seen: [] }) })
    assert.equal(res.status, 200)
  })

  test('treats a missing seen list as empty', async () => {
    const { seen, ...withoutSeen } = tools()
    await call('PUT', '/settings', { tools: withoutSeen })
    assert.deepEqual((await call('GET', '/settings')).body.tools.seen, [])
  })

  describe('rejects settings that are not valid', () => {
    const invalid = [
      ['a body that is not an object', 'tools', 'not an object'],
      ['a list instead of an object', 'tools', []],
      ['an order that is not a list', 'tools', { ...{ enabled: ['a'], welcomed: true }, order: 'a' }],
      ['an enabled list that is missing', 'tools', { order: ['a'], welcomed: true }],
      ['no enabled tool at all', 'tools', { order: ['a'], enabled: [], welcomed: true }],
      ['an enabled tool that is not in the order', 'tools', { order: ['a'], enabled: ['b'], welcomed: true }],
      ['the same tool twice in the order', 'tools', { order: ['a', 'a'], enabled: ['a'], welcomed: true }],
      ['the same tool twice in enabled', 'tools', { order: ['a'], enabled: ['a', 'a'], welcomed: true }],
      ['an id that is not text', 'tools', { order: [1], enabled: [1], welcomed: true }],
      ['an empty id', 'tools', { order: [''], enabled: [''], welcomed: true }],
      ['an id that is too long', 'tools', { order: ['x'.repeat(41)], enabled: ['x'.repeat(41)], welcomed: true }],
      ['more than 50 tools', 'tools', (() => { const ids = Array.from({ length: 51 }, (_, i) => `t${i}`); return { order: ids, enabled: ids, welcomed: true } })()],
      ['a welcomed flag that is not true or false', 'tools', { order: ['a'], enabled: ['a'], welcomed: 'yes' }],
      ['a missing welcomed flag', 'tools', { order: ['a'], enabled: ['a'] }],
      ['a seen list that is not a list', 'tools', { order: ['a'], enabled: ['a'], seen: 'a', welcomed: true }],
      ['a setting nobody knows inside the tools', 'tools', { order: ['a'], enabled: ['a'], welcomed: true, theme: 'dark' }]
    ]

    for (const [name, key, value] of invalid) {
      test(`${name}`, async () => {
        const before = (await call('GET', '/settings')).body
        const res = await call('PUT', '/settings', { [key]: value })

        assert.equal(res.status, 400)
        assert.equal(typeof res.body.error, 'string')
        assert.deepEqual((await call('GET', '/settings')).body, before, 'a rejected request must not change anything')
      })
    }

    test('a setting nobody knows', async () => {
      const res = await call('PUT', '/settings', { colour: 'red' })
      assert.equal(res.status, 400)
      assert.match(res.body.error, /unknown setting/)
    })

    test('an empty body', async () => {
      assert.equal((await call('PUT', '/settings', {})).status, 400)
    })

    test('a body that is a list', async () => {
      assert.equal((await call('PUT', '/settings', [])).status, 400)
    })

    test('a valid setting next to an invalid one saves neither', async () => {
      await call('DELETE', '/settings')
      const res = await call('PUT', '/settings', { tools: tools(), colour: 'red' })
      assert.equal(res.status, 400)
      assert.deepEqual((await call('GET', '/settings')).body, {})
    })
  })

  test('forgets everything on DELETE, so the next start looks like a new diary', async () => {
    await call('PUT', '/settings', { tools: tools() })
    const res = await call('DELETE', '/settings')

    assert.deepEqual(res.body, { success: true })
    assert.deepEqual((await call('GET', '/settings')).body, {})
  })

  test('leaves the diary content alone when the settings are reset', async () => {
    const { body: todo } = await call('POST', '/todos', { title: 'Still here' })
    await call('DELETE', '/settings')
    assert.ok((await call('GET', '/todos')).body.some(t => t.id === todo.id))
  })
})

describe('events', () => {
  const event = (extra = {}) => ({ title: 'Dentist', date: '2026-12-11', time: '09:30', note: 'Bring the card', ...extra })

  test('creates an event with a generated id', async () => {
    const res = await call('POST', '/events', event())
    assert.equal(res.status, 200)
    assert.match(res.body.id, UUID)
    assert.equal(res.body.title, 'Dentist')
    assert.equal(res.body.date, '2026-12-11')
    assert.equal(res.body.time, '09:30')
    assert.equal(res.body.note, 'Bring the card')
    assert.ok(res.body.created_at)
  })

  test('an event without a time is an all-day event, and the note defaults to empty', async () => {
    const res = await call('POST', '/events', { title: 'Holiday', date: '2026-12-24' })
    assert.equal(res.body.time, null)
    assert.equal(res.body.note, '')

    const cleared = await call('POST', '/events', { title: 'Cleared', date: '2026-12-24', time: '' })
    assert.equal(cleared.body.time, null)
  })

  test('trims the title', async () => {
    const res = await call('POST', '/events', event({ title: '  Dentist  ' }))
    assert.equal(res.body.title, 'Dentist')
  })

  test('lists events by date, all-day first within a day, then by time', async () => {
    const make = async (title, date, time) => (await call('POST', '/events', { title, date, time })).body.id
    const ids = [
      await make('late', '2031-01-02', '18:00'),
      await make('early', '2031-01-02', '07:15'),
      await make('all day', '2031-01-02'),
      await make('before', '2031-01-01', '23:59'),
      await make('after', '2031-02-01')
    ]
    const mine = (await call('GET', '/events')).body.map(e => e.id).filter(id => ids.includes(id))
    assert.deepEqual(mine, [ids[3], ids[2], ids[1], ids[0], ids[4]])
  })

  test('keeps the order of events that share a date and time', async () => {
    const a = (await call('POST', '/events', { title: 'a', date: '2032-05-05', time: '10:00' })).body.id
    const b = (await call('POST', '/events', { title: 'b', date: '2032-05-05', time: '10:00' })).body.id
    const mine = (await call('GET', '/events')).body.map(e => e.id).filter(id => [a, b].includes(id))
    assert.deepEqual(mine, [a, b])
  })

  test('updates an event, including moving it to another day and clearing the time', async () => {
    const { body: created } = await call('POST', '/events', event())
    const put = await call('PUT', `/events/${created.id}`, { id: created.id, title: 'Moved', date: '2027-01-05', time: null, note: '' })
    assert.deepEqual(put.body, { success: true })

    const saved = (await call('GET', '/events')).body.find(e => e.id === created.id)
    assert.equal(saved.title, 'Moved')
    assert.equal(saved.date, '2027-01-05')
    assert.equal(saved.time, null)
    assert.equal(saved.note, '')
  })

  test('deletes an event, and deleting it again is harmless', async () => {
    const { body: created } = await call('POST', '/events', event())
    assert.equal((await call('DELETE', `/events/${created.id}`)).status, 200)
    assert.ok(!(await call('GET', '/events')).body.some(e => e.id === created.id))
    assert.equal((await call('DELETE', `/events/${created.id}`)).status, 200)
  })

  test('stores quotes in a title safely', async () => {
    const title = `Robert'); DROP TABLE events;--`
    const { body } = await call('POST', '/events', event({ title }))
    assert.equal(body.title, title)
    assert.equal((await call('GET', '/events')).status, 200)
  })

  describe('rejects events that are not valid', () => {
    const cases = [
      ['no title', { title: undefined }, /title/],
      ['an empty title', { title: '' }, /title/],
      ['a title of only spaces', { title: '   ' }, /title/],
      ['a title that is not text', { title: 5 }, /title/],
      ['a title over 200 characters', { title: 'x'.repeat(201) }, /title/],
      ['no date', { date: undefined }, /date/],
      ['a date that is not text', { date: 20261211 }, /date/],
      ['a date in the wrong format', { date: '11.12.2026' }, /date/],
      ['a date with a time attached', { date: '2026-12-11T10:00:00Z' }, /date/],
      ['a month 13', { date: '2026-13-01' }, /date/],
      ['a month 0', { date: '2026-00-10' }, /date/],
      ['a day 0', { date: '2026-05-00' }, /date/],
      ['the 31st of a 30-day month', { date: '2026-04-31' }, /date/],
      ['the 29th of February in a normal year', { date: '2026-02-29' }, /date/],
      ['the 29th of February in a century year', { date: '2100-02-29' }, /date/],
      ['a time of 24:00', { time: '24:00' }, /time/],
      ['a time with 60 minutes', { time: '10:60' }, /time/],
      ['a time without leading zero', { time: '9:30' }, /time/],
      ['a time with seconds', { time: '09:30:00' }, /time/],
      ['a time that is a number', { time: 930 }, /time/],
      ['a note that is not text', { note: 7 }, /note/],
      ['a note over 5000 characters', { note: 'x'.repeat(5001) }, /note/]
    ]
    for (const [name, extra, message] of cases) {
      test(`${name} (create and update)`, async () => {
        const { body: created } = await call('POST', '/events', event())
        const bad = { ...event(), ...extra }

        const post = await call('POST', '/events', bad)
        assert.equal(post.status, 400)
        assert.match(post.body.error, message)

        const put = await call('PUT', `/events/${created.id}`, bad)
        assert.equal(put.status, 400)

        // A refused update leaves the event as it was
        const kept = (await call('GET', '/events')).body.find(e => e.id === created.id)
        assert.equal(kept.title, 'Dentist')
      })
    }

    test('a body that is not an object', async () => {
      const res = await call('POST', '/events', [])
      assert.equal(res.status, 400)
    })

    test('refused events are not stored', async () => {
      const before = (await call('GET', '/events')).body.length
      await call('POST', '/events', event({ date: '2026-02-30' }))
      assert.equal((await call('GET', '/events')).body.length, before)
    })
  })

  describe('end times', () => {
    test('stores an end time, changes it and clears it', async () => {
      const { body: created } = await call('POST', '/events', event({ end_time: '10:30' }))
      assert.equal(created.end_time, '10:30')

      await call('PUT', `/events/${created.id}`, event({ end_time: '11:00' }))
      assert.equal((await call('GET', '/events')).body.find(e => e.id === created.id).end_time, '11:00')

      await call('PUT', `/events/${created.id}`, event({ end_time: null }))
      assert.equal((await call('GET', '/events')).body.find(e => e.id === created.id).end_time, null)
    })

    test('an event without an end time has none', async () => {
      assert.equal((await call('POST', '/events', event())).body.end_time, null)
      assert.equal((await call('POST', '/events', event({ end_time: '' }))).body.end_time, null)
    })

    for (const [name, extra, message] of [
      ['an end before the start', { end_time: '09:00' }, /after/],
      ['an end equal to the start', { end_time: '09:30' }, /after/],
      ['an end without a start', { time: null, end_time: '10:00' }, /needs a time/],
      ['an end that is not a time', { end_time: '25:00' }, /end_time/],
      ['an end that is a number', { end_time: 1000 }, /end_time/]
    ]) {
      test(`rejects ${name}`, async () => {
        const res = await call('POST', '/events', event(extra))
        assert.equal(res.status, 400)
        assert.match(res.body.error, message)
      })
    }
  })

  test('accepts the 29th of February in a leap year, also a century leap year', async () => {
    assert.equal((await call('POST', '/events', event({ date: '2028-02-29' }))).status, 200)
    assert.equal((await call('POST', '/events', event({ date: '2000-02-29' }))).status, 200)
  })

  test('accepts a title of 200 characters and a note of 5000', async () => {
    const res = await call('POST', '/events', event({ title: 'x'.repeat(200), note: 'y'.repeat(5000) }))
    assert.equal(res.status, 200)
  })
})

describe('links', () => {
  const link = (extra = {}) => ({ title: 'Docs', url: 'https://example.org/docs', note: 'Read this', collection: 'Work', ...extra })

  test('creates a link with a generated id', async () => {
    const res = await call('POST', '/links', link())
    assert.equal(res.status, 200)
    assert.match(res.body.id, UUID)
    assert.deepEqual([res.body.title, res.body.url, res.body.note, res.body.collection], ['Docs', 'https://example.org/docs', 'Read this', 'Work'])
    assert.ok(res.body.created_at)
  })

  test('a link without a title is shown under its host, and note and collection default to empty', async () => {
    const res = await call('POST', '/links', { url: 'https://www.example.org/a/b?x=1#top' })
    assert.equal(res.body.title, 'www.example.org')
    assert.equal(res.body.note, '')
    assert.equal(res.body.collection, '')
    assert.equal(res.body.url, 'https://www.example.org/a/b?x=1#top')
  })

  test('trims the address, the title and the collection, and writes the address the way the parser does', async () => {
    const res = await call('POST', '/links', { url: '  HTTPS://Example.ORG  ', title: '  T  ', collection: '  Work  ' })
    assert.equal(res.body.url, 'https://example.org/')
    assert.equal(res.body.title, 'T')
    assert.equal(res.body.collection, 'Work')
  })

  test('accepts http and https, ports, paths and non-ASCII host names', async () => {
    for (const url of ['http://localhost:8080/x', 'https://example.org:8443', 'http://192.168.0.1/', 'https://bücher.example/']) {
      assert.equal((await call('POST', '/links', { url })).status, 200, url)
    }
  })

  test('lists the newest link first', async () => {
    const ids = []
    for (let i = 0; i < 4; i++) ids.push((await call('POST', '/links', link({ title: `L${i}` }))).body.id)
    const mine = (await call('GET', '/links')).body.map(l => l.id).filter(id => ids.includes(id))
    assert.deepEqual(mine, [...ids].reverse())
  })

  test('updates every field', async () => {
    const { body: created } = await call('POST', '/links', link())
    await call('PUT', `/links/${created.id}`, { title: 'New', url: 'http://example.com/', note: '', collection: 'Home' })
    const saved = (await call('GET', '/links')).body.find(l => l.id === created.id)
    assert.deepEqual([saved.title, saved.url, saved.note, saved.collection], ['New', 'http://example.com/', '', 'Home'])
  })

  test('deletes a link, and deleting it again is harmless', async () => {
    const { body: created } = await call('POST', '/links', link())
    assert.equal((await call('DELETE', `/links/${created.id}`)).status, 200)
    assert.ok(!(await call('GET', '/links')).body.some(l => l.id === created.id))
    assert.equal((await call('DELETE', `/links/${created.id}`)).status, 200)
  })

  test('stores quotes in a title safely', async () => {
    const title = `Robert'); DROP TABLE links;--`
    assert.equal((await call('POST', '/links', link({ title }))).body.title, title)
    assert.equal((await call('GET', '/links')).status, 200)
  })

  describe('only http and https addresses are accepted', () => {
    for (const url of [
      'javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' javascript:alert(1)', 'javascript://example.org/%0Aalert(1)',
      'data:text/html,<script>alert(1)</script>', 'vbscript:msgbox(1)', 'file:///etc/passwd', 'ftp://example.org/file',
      'blob:https://example.org/uuid', 'about:blank', 'mailto:me@example.org', 'tel:+4312345', 'chrome://settings'
    ]) {
      test(`rejects ${url}`, async () => {
        const res = await call('POST', '/links', link({ url }))
        assert.equal(res.status, 400)
        assert.match(res.body.error, /url/)
      })
    }

    test('a refused address is not stored, also on update, and the link stays as it was', async () => {
      const { body: created } = await call('POST', '/links', link())
      const before = (await call('GET', '/links')).body.length
      assert.equal((await call('POST', '/links', link({ url: 'javascript:alert(1)' }))).status, 400)
      assert.equal((await call('GET', '/links')).body.length, before)

      const put = await call('PUT', `/links/${created.id}`, link({ url: 'javascript:alert(1)' }))
      assert.equal(put.status, 400)
      assert.equal((await call('GET', '/links')).body.find(l => l.id === created.id).url, 'https://example.org/docs')
    })
  })

  describe('rejects links that are not valid', () => {
    const cases = [
      ['no address', { url: undefined }, /url/],
      ['an empty address', { url: '' }, /url/],
      ['an address of only spaces', { url: '   ' }, /url/],
      ['an address that is not text', { url: 5 }, /url/],
      ['an address without a scheme', { url: 'example.org' }, /url/],
      ['an address with a space', { url: 'https://exa mple.org' }, /spaces/],
      ['an address with a user name and password', { url: 'https://user:secret@example.org' }, /user name/],
      ['an address with only a user name', { url: 'https://admin@example.org' }, /user name/],
      ['an address without a host', { url: 'https://' }, /url/],
      ['an address over 2000 characters', { url: 'https://example.org/' + 'a'.repeat(2000) }, /2000/],
      ['a title that is not text', { title: 5 }, /title/],
      ['a title over 200 characters', { title: 'x'.repeat(201) }, /title/],
      ['a note that is not text', { note: 5 }, /note/],
      ['a note over 5000 characters', { note: 'x'.repeat(5001) }, /note/],
      ['a collection that is not text', { collection: 5 }, /collection/],
      ['a collection over 60 characters', { collection: 'x'.repeat(61) }, /collection/]
    ]
    for (const [name, extra, message] of cases) {
      test(`${name}`, async () => {
        const res = await call('POST', '/links', { ...link(), ...extra })
        assert.equal(res.status, 400)
        assert.match(res.body.error, message)
      })
    }

    test('a body that is not an object', async () => {
      assert.equal((await call('POST', '/links', [])).status, 400)
    })
  })
})

describe('length limits', () => {
  const LONG = 'x'.repeat(201)

  test('a title above 200 characters is refused with 400 on every older route, also on update', async () => {
    for (const [route, extra] of [['entries', { content: '' }], ['drawings', { data: '' }], ['todos', {}], ['snippets', { code: '' }]]) {
      const bad = await call('POST', `/${route}`, { title: LONG, ...extra })
      assert.equal(bad.status, 400, route)
      assert.match(bad.body.error, /title can have at most 200/)
      const ok = await call('POST', `/${route}`, { title: 'x'.repeat(200), ...extra })
      assert.equal(ok.status, 200, route)
      const put = await call('PUT', `/${route}/${ok.body.id}`, { title: LONG, content: '', data: '', code: '' })
      assert.equal(put.status, 400, route + ' update')
    }
  })

  test('a note or code above 200,000 characters is refused, exactly 200,000 is accepted', async () => {
    const big = 'y'.repeat(200001)
    assert.equal((await call('POST', '/entries', { title: 'a', content: big })).status, 400)
    assert.equal((await call('POST', '/snippets', { title: 'a', code: big })).status, 400)
    assert.equal((await call('POST', '/entries', { title: 'a', content: 'y'.repeat(200000) })).status, 200)
    assert.equal((await call('POST', '/snippets', { title: 'a', code: 'y'.repeat(200000) })).status, 200)
  })
})
