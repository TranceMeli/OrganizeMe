// Checks what the older routes (entries, drawings, todos, snippets) receive, with the same style
// of answer as the newer ones: a 400 with { error }, instead of a database error.

// spec: { field: 'required' | 'optional' }. Every present value must be a string
// (done is the exception and must be true, false, 0 or 1). A title may be empty: the app shows it as "Untitled".
export function checkBody(body, spec) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'the body must be a JSON object'
  for (const [field, need] of Object.entries(spec)) {
    const value = body[field]
    if (value === undefined || value === null) {
      if (need === 'required') return `${field} is required`
      continue
    }
    if (field === 'done') {
      if (![true, false, 0, 1].includes(value)) return 'done must be true or false'
    } else if (typeof value !== 'string') {
      return `${field} must be text`
    }
  }
  return null
}

// Answers 404 when an update touched no row, so that an edit is never lost silently
export function updated(res, err, ctx) {
  if (err) return res.status(500).json(err)
  if (ctx.changes === 0) return res.status(404).json({ error: 'not found' })
  res.json({ success: true })
}
