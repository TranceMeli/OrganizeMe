// Checks a web address before it is saved or shown as a link. Only http and https are allowed, so a
// link can never run script. The backend checks the same rules, this gives the answer while typing.

/**
 * Returns { ok: true, url, host } for an address that can be saved, or { ok: false, problem }.
 * The problem is a sentence for the user.
 */
export function checkAddress(input) {
  const text = (input ?? '').trim()
  if (!text) return { ok: false, problem: 'Enter an address', empty: true }
  if (/\s/.test(text)) return { ok: false, problem: 'An address has no spaces' }

  let parsed
  try { parsed = new URL(text) } catch { return { ok: false, problem: 'Enter a full address, like https://example.org' } }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, problem: 'Only addresses that start with http:// or https:// are allowed' }
  }
  if (!parsed.hostname) return { ok: false, problem: 'The address needs a host name' }
  if (parsed.username || parsed.password) return { ok: false, problem: 'Leave the user name and password out of the address' }
  return { ok: true, url: parsed.href, host: parsed.hostname }
}

/** The address if it is safe to use as a link target, otherwise null. Guards against bad data in the database. */
export function safeHref(url) {
  const result = checkAddress(url)
  return result.ok ? result.url : null
}
