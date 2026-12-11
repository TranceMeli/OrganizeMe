import { describe, expect, it } from 'vitest'
import { checkAddress, safeHref } from '@/utils/url'

describe('checkAddress', () => {
  it('accepts http and https and gives back the address as the parser writes it', () => {
    expect(checkAddress('https://example.org')).toEqual({ ok: true, url: 'https://example.org/', host: 'example.org' })
    expect(checkAddress('  http://localhost:8080/a?b=1#c  ')).toMatchObject({ ok: true, url: 'http://localhost:8080/a?b=1#c', host: 'localhost' })
    expect(checkAddress('HTTPS://Example.ORG/Path').url).toBe('https://example.org/Path')
  })

  it.each([
    'javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,hi', 'vbscript:x', 'file:///etc/passwd',
    'ftp://example.org', 'blob:https://example.org/x', 'about:blank', 'mailto:a@b.c', 'tel:123'
  ])('refuses %s because it is not http or https', (address) => {
    const result = checkAddress(address)
    expect(result.ok).toBe(false)
    expect(result.problem).toMatch(/http/)
  })

  it('says what is missing in plain words', () => {
    expect(checkAddress('')).toMatchObject({ ok: false, empty: true, problem: 'Enter an address' })
    expect(checkAddress('   ').empty).toBe(true)
    expect(checkAddress('example.org').problem).toBe('Enter a full address, like https://example.org')
    expect(checkAddress('https://exa mple.org').problem).toBe('An address has no spaces')
    expect(checkAddress('https://user:pw@example.org').problem).toMatch(/user name/)
    expect(checkAddress(null).ok).toBe(false)
    expect(checkAddress(undefined).ok).toBe(false)
  })
})

describe('safeHref', () => {
  it('lets a web address through and nothing else', () => {
    expect(safeHref('https://example.org/x')).toBe('https://example.org/x')
    expect(safeHref('javascript:alert(1)')).toBeNull()
    expect(safeHref('')).toBeNull()
    expect(safeHref(null)).toBeNull()
  })
})
