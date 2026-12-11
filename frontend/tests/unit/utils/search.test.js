import { describe, expect, it } from 'vitest'
import { matches, snippet, stripTags } from '@/utils/search'

describe('matches', () => {
  it('ignores case and finds a word anywhere in the text', () => {
    expect(matches('PLANTS', 'Water the plants')).toBe(true)
    expect(matches('ater', 'Water the plants')).toBe(true)
  })

  it('needs every word, in any order', () => {
    expect(matches('plants water', 'Water the plants')).toBe(true)
    expect(matches('water cats', 'Water the plants')).toBe(false)
  })

  it('looks through several texts and skips missing ones', () => {
    expect(matches('milk', 'Shopping', null, undefined, 'Bread and milk')).toBe(true)
  })

  it('finds nothing for an empty query, so an empty box lists nothing', () => {
    expect(matches('', 'anything')).toBe(false)
    expect(matches('   ', 'anything')).toBe(false)
  })

  it('does not treat the query as a pattern', () => {
    expect(matches('.*', 'abc')).toBe(false)
    expect(matches('(', 'f(x)')).toBe(true)
  })
})

describe('stripTags', () => {
  it('leaves the text of a note', () => {
    expect(stripTags('<p>Hello <strong>world</strong></p><p>Two</p>')).toBe('Hello world Two')
    expect(stripTags(undefined)).toBe('')
  })
})

describe('snippet', () => {
  it('shows the text around the hit with dots where it was cut', () => {
    const text = 'a'.repeat(50) + ' needle ' + 'b'.repeat(80)
    const result = snippet(text, 'needle')
    expect(result).toContain('needle')
    expect(result.startsWith('…')).toBe(true)
    expect(result.endsWith('…')).toBe(true)
  })

  it('shows the start of a short text as it is', () => {
    expect(snippet('short text', 'text')).toBe('short text')
    expect(snippet('some words here', 'missing')).toBe('some words here')
  })
})
