import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

// A small made-up registry, so the tests do not depend on which tools the app ships
vi.mock('@/modules/registry', () => ({
  tools: [
    { id: 'a', defaultOn: true },
    { id: 'b', defaultOn: true },
    { id: 'c', defaultOn: false },
    { id: 'd', defaultOn: false }
  ]
}))
vi.mock('@/services/settingsService', () => ({ getSettings: vi.fn(), saveSettings: vi.fn() }))

import * as service from '@/services/settingsService'
import { useSettingsStore } from '@/stores/settingsStore'

const saved = (extra = {}) => ({ order: ['a', 'b', 'c', 'd'], enabled: ['a', 'b'], seen: ['a', 'b'], welcomed: true, ...extra })

let store

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  setActivePinia(createPinia())
  service.saveSettings.mockResolvedValue()
  store = useSettingsStore()
})

afterEach(() => vi.useRealTimers())

describe('a diary that has not chosen yet', () => {
  it('starts with the tools that are on by default, and has not seen the welcome page', () => {
    expect(store.enabledIds).toEqual(['a', 'b'])
    expect(store.order).toEqual(['a', 'b', 'c', 'd'])
    expect(store.welcomed).toBe(false)
    expect(store.loaded).toBe(false)
  })

  it('stays on the defaults when the server has no settings, and saves nothing', async () => {
    service.getSettings.mockResolvedValue({})
    await store.load()
    await vi.advanceTimersByTimeAsync(1000)

    expect(store.enabledIds).toEqual(['a', 'b'])
    expect(store.welcomed).toBe(false)
    expect(store.loaded).toBe(true)
    expect(service.saveSettings).not.toHaveBeenCalled()
    expect(localStorage.getItem('organizeme-tools')).toBeNull()
  })
})

describe('load', () => {
  it('takes over what the server saved', async () => {
    service.getSettings.mockResolvedValue({ tools: saved({ order: ['c', 'a', 'b', 'd'], enabled: ['c', 'b'] }) })
    await store.load()

    expect(store.enabledIds).toEqual(['c', 'b'])
    expect(store.welcomed).toBe(true)
  })

  it('keeps a copy for the next start', async () => {
    service.getSettings.mockResolvedValue({ tools: saved({ enabled: ['b'] }) })
    await store.load()
    expect(JSON.parse(localStorage.getItem('organizeme-tools')).enabled).toEqual(['b'])
  })

  it('starts from that copy, before the server has answered', () => {
    localStorage.setItem('organizeme-tools', JSON.stringify(saved({ enabled: ['c'] })))
    setActivePinia(createPinia())
    expect(useSettingsStore().enabledIds).toEqual(['c'])
  })

  it('keeps the copy and reports the problem when the server cannot be reached', async () => {
    localStorage.setItem('organizeme-tools', JSON.stringify(saved({ enabled: ['d'] })))
    setActivePinia(createPinia())
    const offline = useSettingsStore()
    service.getSettings.mockRejectedValue(new TypeError('Failed to fetch'))

    await expect(offline.load()).rejects.toThrow('Failed to fetch')
    expect(offline.enabledIds).toEqual(['d'])
    expect(offline.loaded).toBe(false)
  })

  it('works when the browser blocks storage', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new DOMException('blocked', 'SecurityError') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('blocked', 'SecurityError') })
    setActivePinia(createPinia())
    const blocked = useSettingsStore()
    service.getSettings.mockResolvedValue({ tools: saved() })

    await expect(blocked.load()).resolves.toBeUndefined()
    expect(blocked.toggle('c')).toBe(true)
    vi.restoreAllMocks()
  })
})

describe('what the saved settings mean for this version', () => {
  it('ignores tools the app does not know', async () => {
    service.getSettings.mockResolvedValue({ tools: saved({ order: ['ghost', 'a', 'b', 'c', 'd'], enabled: ['ghost', 'b'], seen: ['ghost'] }) })
    await store.load()

    expect(store.order).not.toContain('ghost')
    expect(store.enabledIds).toEqual(['b'])
    expect(store.seen).not.toContain('ghost')
  })

  it('adds a tool the settings have never heard of as the last one, hidden', async () => {
    // d is in the registry, but the saved settings come from a version without it
    service.getSettings.mockResolvedValue({ tools: saved({ order: ['b', 'a', 'c'], enabled: ['a'] }) })
    await store.load()

    expect(store.order).toEqual(['b', 'a', 'c', 'd'])
    expect(store.enabledIds).toEqual(['a'])
    expect(store.enabled).not.toContain('d')
  })

  it('falls back to the default tools when every saved tool is unknown', async () => {
    service.getSettings.mockResolvedValue({ tools: saved({ order: ['x', 'y'], enabled: ['x', 'y'] }) })
    await store.load()
    expect(store.enabledIds).toEqual(['a', 'b'])
  })

  it('survives damaged settings', async () => {
    service.getSettings.mockResolvedValue({ tools: { order: 'nonsense', enabled: null, welcomed: 'yes' } })
    await store.load()

    expect(store.enabledIds).toEqual(['a', 'b'])
    expect(store.welcomed).toBe(false)
  })

  it('counts a welcomed flag only when it is exactly true', async () => {
    service.getSettings.mockResolvedValue({ tools: saved({ welcomed: 1 }) })
    await store.load()
    expect(store.welcomed).toBe(false)
  })
})

describe('toggle', () => {
  beforeEach(async () => {
    service.getSettings.mockResolvedValue({ tools: saved() })
    await store.load()
  })

  it('hides a tool and shows it again', () => {
    expect(store.toggle('b')).toBe(true)
    expect(store.enabledIds).toEqual(['a'])

    expect(store.toggle('b')).toBe(true)
    expect(store.enabledIds).toEqual(['a', 'b'])
  })

  it('puts a tool that is shown again at its old place', () => {
    store.toggle('a')
    store.toggle('a')
    expect(store.enabledIds).toEqual(['a', 'b'])
  })

  it('does not hide the last visible tool', () => {
    store.toggle('b')
    expect(store.toggle('a')).toBe(false)
    expect(store.enabledIds).toEqual(['a'])
  })

  it('ignores an id that does not exist', () => {
    expect(store.toggle('ghost')).toBe(false)
    expect(store.enabledIds).toEqual(['a', 'b'])
  })

  it('saves the change once, after a short wait', async () => {
    store.toggle('c')
    store.toggle('d')
    expect(service.saveSettings).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(500)
    expect(service.saveSettings).toHaveBeenCalledTimes(1)
    expect(service.saveSettings).toHaveBeenCalledWith({
      order: ['a', 'b', 'c', 'd'], enabled: ['a', 'b', 'c', 'd'], seen: ['a', 'b'], welcomed: true
    })
  })

  it('sends a copy, so a later change cannot alter a request that is queued', async () => {
    store.toggle('c')
    const sent = store.snapshot
    store.toggle('d')
    expect(sent.enabled).toEqual(['a', 'b', 'c'])
  })

  it('updates the copy for the next start at once', () => {
    store.toggle('c')
    expect(JSON.parse(localStorage.getItem('organizeme-tools')).enabled).toContain('c')
  })
})

describe('move', () => {
  beforeEach(async () => {
    service.getSettings.mockResolvedValue({ tools: saved({ enabled: ['a', 'b', 'd'] }) })
    await store.load()
  })

  it('moves a tool down among the visible ones', () => {
    expect(store.move('a', 'down')).toBe(true)
    expect(store.enabledIds).toEqual(['b', 'a', 'd'])
  })

  it('moves a tool up', () => {
    store.move('d', 'up')
    expect(store.enabledIds).toEqual(['a', 'd', 'b'])
  })

  it('swaps with the next visible tool and leaves the hidden one in place', () => {
    // c is hidden and sits between b and d
    store.move('b', 'down')
    expect(store.order).toEqual(['a', 'd', 'c', 'b'])
  })

  it('does nothing at the ends', () => {
    expect(store.move('a', 'up')).toBe(false)
    expect(store.move('d', 'down')).toBe(false)
    expect(store.enabledIds).toEqual(['a', 'b', 'd'])
  })

  it('does not move a hidden tool', () => {
    expect(store.move('c', 'up')).toBe(false)
    expect(store.order).toEqual(['a', 'b', 'c', 'd'])
  })

  it('saves the new order', async () => {
    store.move('a', 'down')
    await vi.advanceTimersByTimeAsync(500)
    expect(service.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ order: ['b', 'a', 'c', 'd'] }))
  })
})

describe('setEnabled', () => {
  beforeEach(async () => {
    service.getSettings.mockResolvedValue({ tools: saved() })
    await store.load()
  })

  it('shows exactly the chosen tools', () => {
    expect(store.setEnabled(['d', 'c'])).toBe(true)
    expect(store.enabledIds).toEqual(['c', 'd'])
  })

  it('ignores unknown ids and repeats', () => {
    store.setEnabled(['c', 'ghost', 'c'])
    expect(store.enabled).toEqual(['c'])
  })

  it('refuses an empty choice', () => {
    expect(store.setEnabled([])).toBe(false)
    expect(store.setEnabled(['ghost'])).toBe(false)
    expect(store.enabledIds).toEqual(['a', 'b'])
  })
})

describe('complete', () => {
  it('ends the welcome page: saves the choice and the fact that it was shown', async () => {
    service.getSettings.mockResolvedValue({})
    await store.load()

    expect(store.complete(['c', 'a'])).toBe(true)
    await vi.advanceTimersByTimeAsync(500)

    expect(store.welcomed).toBe(true)
    expect(store.enabledIds).toEqual(['a', 'c'])
    expect(service.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ welcomed: true, enabled: ['c', 'a'] }))
  })

  it('does not end the welcome page with nothing chosen', () => {
    expect(store.complete([])).toBe(false)
    expect(store.welcomed).toBe(false)
  })

  it('counts the chosen tools as seen', () => {
    store.complete(['c'])
    expect(store.seen).toContain('c')
  })
})

describe('markSeen', () => {
  it('remembers tools and saves only when something is new', async () => {
    service.getSettings.mockResolvedValue({ tools: saved() })
    await store.load()

    store.markSeen(['a'])
    await vi.advanceTimersByTimeAsync(500)
    expect(service.saveSettings).not.toHaveBeenCalled()

    store.markSeen(['c', 'ghost'])
    await vi.advanceTimersByTimeAsync(500)
    expect(store.seen).toEqual(['a', 'b', 'c'])
    expect(service.saveSettings).toHaveBeenCalledTimes(1)
  })
})
