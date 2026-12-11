// Plain text search for the tools: every word of the query has to appear somewhere in the text,
// whatever the case. No fuzzy matching, so a result is always something the user can see.

/** Text of an HTML note without its tags. */
export const stripTags = (html = '') => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()

export function matches(query, ...texts) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return false
  const haystack = texts.filter(Boolean).join(' \n ').toLowerCase()
  return words.every(word => haystack.includes(word))
}

/** A short piece of text around the first hit, for the result list. */
export function snippet(text, query, length = 70) {
  const plain = text.replace(/\s+/g, ' ').trim()
  const word = query.toLowerCase().split(/\s+/).find(Boolean)
  const at = word ? plain.toLowerCase().indexOf(word) : -1
  if (at < 0) return plain.slice(0, length)
  const start = Math.max(0, at - 20)
  return (start ? '…' : '') + plain.slice(start, start + length) + (start + length < plain.length ? '…' : '')
}
