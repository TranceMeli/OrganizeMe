import { beforeEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createPinia, setActivePinia } from 'pinia'
import { starterSets, tools, toolById } from '@/modules/registry'
import { readTokens } from './helpers/contrast'

// Every tool describes itself in a manifest, and App.vue only works through the registry.
// These tests are the contract: a new tool that breaks one of them would break the app in a way
// that is easy to miss, such as a tab without a colour or two tools that share a shortcut.

const appCss = readFileSync('src/App.vue', 'utf8')
const day = readTokens(appCss, '.layout')
const night = { ...day, ...readTokens(appCss, '.layout.dark') }

describe('registry', () => {
  it('lists the tools in their default order', () => {
    expect(tools.map(t => t.id)).toEqual(['notebook', 'drawing', 'todo', 'code', 'calendar', 'links'])
  })

  it('finds a tool by its id', () => {
    expect(toolById('todo').label).toBe('Todos')
    expect(toolById('missing')).toBeUndefined()
  })

  it('gives every tool a different id, label and shortcut', () => {
    for (const key of ['id', 'label', 'short', 'shortcut']) {
      const values = tools.map(t => t[key])
      expect(new Set(values).size, `two tools share the same ${key}`).toBe(values.length)
    }
  })

  it('shows at least one tool by default, so a diary that has not chosen is never empty', () => {
    expect(tools.filter(t => t.defaultOn).length).toBeGreaterThan(0)
    for (const tool of tools) expect(typeof tool.defaultOn, `${tool.id}.defaultOn`).toBe('boolean')
  })

  it('uses ids that are safe in a CSS token name and a data attribute', () => {
    for (const { id } of tools) expect(id).toMatch(/^[a-z][a-z0-9-]*$/)
  })

  it('uses single digits as shortcuts, because the app listens for Alt plus a digit', () => {
    for (const { shortcut, id } of tools) {
      expect(Number.isInteger(shortcut) && shortcut >= 1 && shortcut <= 9, `${id} has shortcut ${shortcut}`).toBe(true)
    }
  })

  it('gives every tool names and an icon to show on its tab', () => {
    for (const tool of tools) {
      expect(tool.label.trim(), `${tool.id} label`).not.toBe('')
      expect(tool.short.trim(), `${tool.id} short label`).not.toBe('')
      expect(tool.icon, `${tool.id} icon`).toMatch(/^[MmLlHhVvCcSsQqTtAaZz0-9 .,-]+$/)
    }
  })

  it('gives every tool two pages, a store, and the actions the app calls', () => {
    for (const tool of tools) {
      expect(tool.left, `${tool.id} left page`).toBeTruthy()
      expect(tool.right, `${tool.id} right page`).toBeTruthy()
      for (const fn of ['useStore', 'load', 'count', 'create', 'headings']) {
        expect(typeof tool[fn], `${tool.id}.${fn}`).toBe('function')
      }
    }
  })

  it('loads the pages of a tool lazily, so they are not part of the first download', () => {
    for (const tool of tools) {
      // defineAsyncComponent wraps the loader, a statically imported component would not have this name
      expect(tool.left.name, `${tool.id} left page`).toBe('AsyncComponentWrapper')
      expect(tool.right.name, `${tool.id} right page`).toBe('AsyncComponentWrapper')
    }
  })

  it('either has an empty state with all three texts or none at all', () => {
    for (const { id, empty } of tools) {
      if (empty === null) continue
      for (const key of ['title', 'text', 'action']) {
        expect(empty[key]?.trim(), `${id} empty.${key}`).toBeTruthy()
      }
    }
  })
})

describe('quick add and search of a tool', () => {
  it('lets a tool take part in quick add with a label, fields and a create function', () => {
    const known = ['title', 'text', 'date', 'time']
    for (const tool of tools.filter(t => t.quickAdd)) {
      expect(tool.quickAdd.label.trim(), tool.id).toBeTruthy()
      expect(tool.quickAdd.fields[0], `${tool.id} starts with a title`).toBe('title')
      for (const field of tool.quickAdd.fields) expect(known, `${tool.id} field ${field}`).toContain(field)
      expect(typeof tool.quickAdd.create, tool.id).toBe('function')
      if (tool.quickAdd.fields.includes('date')) expect(tool.quickAdd.dateLabel, `${tool.id} date label`).toBeTruthy()
    }
  })

  it('has note, todo and event for quick add', () => {
    expect(tools.filter(t => t.quickAdd).map(t => t.quickAdd.label)).toEqual(['Note', 'Todo', 'Event'])
  })

  it('lets every tool be searched, and opened from a result', () => {
    for (const tool of tools) {
      expect(typeof tool.search, `${tool.id}.search`).toBe('function')
      expect(typeof tool.reveal, `${tool.id}.reveal`).toBe('function')
    }
  })

  beforeEach(() => setActivePinia(createPinia()))

  it.each(tools.map(t => [t.id, t]))('%s finds nothing in an empty store', (_id, tool) => {
    expect(tool.search(tool.useStore(), 'anything')).toEqual([])
  })
})

describe('what a tool says about itself', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it.each(tools.map(t => [t.id, t]))('%s counts its items and names its pages', (_id, tool) => {
    const store = tool.useStore()
    expect(tool.count(store)).toBe(0)

    const headings = tool.headings(store)
    expect(Object.keys(headings).sort()).toEqual(['count', 'left', 'right'])
    for (const text of Object.values(headings)) expect(text).toBeTruthy()
  })

  it('shows a singular and a plural count', () => {
    const store = toolById('notebook').useStore()
    store.entries = [{ id: 'a' }]
    expect(toolById('notebook').headings(store).count).toBe('1 entry')
    store.entries = [{ id: 'a' }, { id: 'b' }]
    expect(toolById('notebook').headings(store).count).toBe('2 entries')
  })
})

describe('colours of a tool', () => {
  it.each(tools.map(t => [t.id]))('%s has a colour for day and night, and for hovering', (id) => {
    for (const [mode, tokens] of [['day', day], ['night', night]]) {
      expect(tokens[`tool-${id}`], `--tool-${id} in ${mode} mode`).toMatch(/^#[0-9a-f]{6}$/i)
      expect(tokens[`tool-${id}-hover`], `--tool-${id}-hover in ${mode} mode`).toMatch(/^#[0-9a-f]{6}$/i)
    }
  })

  it('has no colour tokens for a tool that does not exist', () => {
    const ids = new Set(tools.map(t => t.id))
    const orphans = Object.keys(day)
      .map(key => key.match(/^tool-([a-z][a-z0-9]*(?:-[a-z0-9]+)*?)(?:-hover)?$/)?.[1])
      .filter(id => id && !ids.has(id))
    expect(orphans).toEqual([])
  })
})

describe('starter sets', () => {
  it('only name tools that exist', () => {
    for (const set of starterSets) {
      for (const id of set.tools) expect(toolById(id), `${set.id} names ${id}`).toBeDefined()
    }
  })

  it('switch on at least one tool, without repeats', () => {
    for (const set of starterSets) {
      expect(set.tools.length, set.id).toBeGreaterThan(0)
      expect(new Set(set.tools).size, set.id).toBe(set.tools.length)
    }
  })

  it('have unique ids, and "everything" really is every tool', () => {
    expect(new Set(starterSets.map(s => s.id)).size).toBe(starterSets.length)
    expect([...starterSets.find(s => s.id === 'everything').tools].sort()).toEqual(tools.map(t => t.id).sort())
  })
})

describe('tool descriptions', () => {
  it('every tool says in a sentence what it is for', () => {
    for (const tool of tools) expect(tool.description, tool.id).toMatch(/^[A-Z].*\.$/)
  })
})
