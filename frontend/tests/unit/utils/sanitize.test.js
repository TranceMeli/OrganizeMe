import { describe, expect, it } from 'vitest'
import { safeHtml } from '@/utils/sanitize'

describe('safeHtml', () => {
  it('keeps the formatting of a note', () => {
    const html = '<h2>Title</h2><p><strong>Bold</strong> <em>and</em> <a href="https://example.com">a link</a></p><ul><li>One</li></ul><table><tbody><tr><td>Cell</td></tr></tbody></table>'
    expect(safeHtml(html)).toBe(html)
  })

  it('removes event handlers', () => {
    const out = safeHtml('<p>Hi</p><img src="x" onerror="window.pwned=1">')
    expect(out).toContain('<img src="x">')
    expect(out).not.toContain('onerror')
  })

  it('removes scripts, frames and javascript: links', () => {
    const out = safeHtml('<script>window.pwned=1</script><iframe src="https://example.com"></iframe><a href="javascript:window.pwned=1">x</a>')
    expect(out).not.toMatch(/<script|<iframe|javascript:/i)
  })

  it('handles empty values', () => {
    expect(safeHtml('')).toBe('')
    expect(safeHtml(null)).toBe('')
    expect(safeHtml(undefined)).toBe('')
  })
})
