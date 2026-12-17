// Runs the backend tests (Node's own test runner) and writes their results in the Allure format,
// so the API tests show up in the dashboard next to the others.
import { spawnSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

const unescapeXml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
const attr = (tag, name) => {
  const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`))
  return m ? unescapeXml(m[1]) : ''
}

/** Returns { ok, count } and writes one -result.json per test into resultsDir. */
export function runBackendTests(backendDir, resultsDir) {
  const run = spawnSync('node --test --test-reporter=junit', { cwd: backendDir, encoding: 'utf8', shell: true, maxBuffer: 64 * 1024 * 1024 })
  const xml = run.stdout ?? ''
  // The XML has nested testsuite elements (describe blocks) and testcase elements (tests)
  const tokens = /<(\/?)(testsuite|testcase)\b([^>]*?)(\/?)>|<(failure|error|skipped)\b/g
  const suites = []
  let current = null
  let clock = Date.now()
  let count = 0
  const finish = (tc) => {
    const start = clock
    clock += Math.max(1, Math.round(tc.seconds * 1000))
    const parents = suites.filter(Boolean)
    const suite = parents[parents.length - 1] ?? 'tests'
    const file = parents[0] ?? 'tests'
    const fullName = [...parents, tc.name].join(' > ')
    const status = tc.skipped ? 'skipped' : tc.failed ? 'failed' : 'passed'
    const result = {
      uuid: randomUUID(),
      historyId: createHash('md5').update('node:test ' + fullName).digest('hex'),
      name: tc.name,
      fullName,
      status,
      ...(tc.failed ? { statusDetails: { message: tc.message } } : {}),
      stage: 'finished',
      start,
      stop: clock,
      labels: [
        { name: 'framework', value: 'node:test' },
        { name: 'language', value: 'javascript' },
        { name: 'parentSuite', value: file },
        { name: 'suite', value: suite },
        { name: 'layer', value: 'integration' }
      ]
    }
    writeFileSync(join(resultsDir, `${result.uuid}-result.json`), JSON.stringify(result))
    count++
  }
  for (const m of xml.matchAll(tokens)) {
    const [, closing, kind, body, selfClose, marker] = m
    if (marker) {
      if (current) {
        if (marker === 'skipped') current.skipped = true
        else { current.failed = true; current.message = current.message || attr(m.input.slice(m.index, m.input.indexOf('>', m.index) + 1), 'message') }
      }
      continue
    }
    if (kind === 'testsuite') {
      if (closing) suites.pop()
      else if (!selfClose) suites.push(attr(body, 'name'))
    } else if (!closing) {
      current = { name: attr(body, 'name'), seconds: Number(attr(body, 'time')) || 0, failed: false, skipped: false, message: '' }
      if (selfClose) { finish(current); current = null }
    } else if (current) {
      finish(current)
      current = null
    }
  }
  return { ok: run.status === 0, count }
}
