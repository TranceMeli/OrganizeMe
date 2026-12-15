import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

let prefs
beforeEach(async () => {
  localStorage.clear()
  vi.resetModules()
  prefs = await import('@/composables/useLayoutPrefs')
})

describe('the share of the left page', () => {
  it('is half and half until the user moves the divider', () => {
    expect(prefs.getSplit('notebook')).toBe(0.5)
  })

  it('is kept per tool', () => {
    prefs.setSplit('notebook', 0.62)
    prefs.setSplit('code', 0.4)
    expect(prefs.getSplit('notebook')).toBe(0.62)
    expect(prefs.getSplit('code')).toBe(0.4)
    expect(prefs.getSplit('drawing')).toBe(0.5)
  })

  it('stays between 30 and 70 percent', () => {
    prefs.setSplit('notebook', 0.05)
    expect(prefs.getSplit('notebook')).toBe(0.3)
    prefs.setSplit('notebook', 0.99)
    expect(prefs.getSplit('notebook')).toBe(0.7)
  })

  it('forgets the value when it is set back to half, so a reset leaves nothing behind', () => {
    prefs.setSplit('notebook', 0.6)
    prefs.setSplit('notebook', 0.5)
    expect(prefs.layoutPrefs.split.notebook).toBeUndefined()
  })

  it('is saved and read again', async () => {
    prefs.setSplit('notebook', 0.65)
    await nextTick()
    vi.resetModules()
    const again = await import('@/composables/useLayoutPrefs')
    expect(again.getSplit('notebook')).toBe(0.65)
  })

  it('ignores stored values that make no sense', async () => {
    localStorage.setItem('organizeme-layout', JSON.stringify({ split: { notebook: 'wide', code: 9, todo: null }, list: { notebook: -5, code: 'x' } }))
    vi.resetModules()
    const again = await import('@/composables/useLayoutPrefs')
    expect(again.getSplit('notebook')).toBe(0.5)
    expect(again.getSplit('code')).toBe(0.7)
    expect(again.getSplit('todo')).toBe(0.5)
    expect(again.getListHeight('notebook')).toBeNull()
    expect(again.getListHeight('code')).toBeNull()
  })

  it('starts with the defaults when the stored text is not JSON', async () => {
    localStorage.setItem('organizeme-layout', '{not json')
    vi.resetModules()
    const again = await import('@/composables/useLayoutPrefs')
    expect(again.getSplit('notebook')).toBe(0.5)
  })
})

describe('the height of the list', () => {
  it('is automatic (null) until the user sets one', () => {
    expect(prefs.getListHeight('notebook')).toBeNull()
  })

  it('is kept per tool in whole pixels, and null sets it back to automatic', () => {
    prefs.setListHeight('notebook', 180.6)
    expect(prefs.getListHeight('notebook')).toBe(181)
    expect(prefs.getListHeight('drawing')).toBeNull()
    prefs.setListHeight('notebook', null)
    expect(prefs.getListHeight('notebook')).toBeNull()
  })
})
