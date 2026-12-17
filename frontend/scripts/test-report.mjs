// Runs every test with Allure results and builds one report plus the dashboard pages.
//   npm run test:report                   backend, frontend and browser tests (Chromium and the production build)
//   npm run test:report -- --no-e2e       without the browser tests
//   npm run test:report -- --report-only  only rebuild the report from existing results
// The report goes to frontend/allure-report/, the raw data to frontend/allure-results/.
import { spawnSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { addLayers } from './allure-layers.mjs'
import { runBackendTests } from './backend-allure.mjs'

const frontend = resolve(import.meta.dirname, '..')
const backend = resolve(frontend, '..', 'backend')
const results = join(frontend, 'allure-results')
const report = join(frontend, 'allure-report')
const noE2e = process.argv.includes('--no-e2e')
const reportOnly = process.argv.includes('--report-only')

if (!reportOnly) {
  rmSync(results, { recursive: true, force: true })
  mkdirSync(results, { recursive: true })
}

function run(title, command, cwd) {
  console.log(`\n=== ${title} ===`)
  const r = spawnSync(command, { cwd, stdio: 'inherit', shell: true })
  return { title, ok: r.status === 0 }
}

const runs = []
if (!reportOnly) {
  console.log('\n=== Backend (node:test) ===')
  const b = runBackendTests(backend, results)
  console.log(`${b.count} backend tests, ${b.ok ? 'all passed' : 'some failed'}`)
  runs.push({ title: 'Backend (node:test)', ok: b.ok && b.count > 0 })
  runs.push(run('Frontend (Vitest)', 'npx vitest run --coverage', frontend))
  if (!noE2e) {
    runs.push(run('Browser, development server (Playwright)', 'npx playwright test --project=chromium', frontend))
    runs.push(run('Browser, production build (Playwright)', 'npx playwright test --config playwright.production.config.js', frontend))
  }
}

// The report is built even when a run failed: that is when it is needed most
console.log('\n=== Allure report ===')
addLayers(results)
const built = spawnSync('npx allure generate allure-results --config allurerc.mjs --clean', { cwd: frontend, stdio: 'inherit', shell: true })
const dashboard = built.status === 0 ? spawnSync('node scripts/test-dashboard.mjs', { cwd: frontend, stdio: 'inherit', shell: true }) : { status: 1 }

console.log('\nResult:')
for (const r of runs) console.log(`  ${r.ok ? 'ok    ' : 'FAILED'} ${r.title}`)
if (built.status === 0) console.log(`\nReport:    ${join(report, 'index.html')}\nDashboard: ${join(report, 'organizeme-dashboard.html')}\nShow it:   npm run test:open`)
process.exit(runs.every((r) => r.ok) && built.status === 0 && dashboard.status === 0 ? 0 : 1)
