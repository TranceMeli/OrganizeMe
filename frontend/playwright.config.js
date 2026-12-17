import os from 'node:os'
import path from 'node:path'
import { defineConfig, devices } from '@playwright/test'

// Every result in the Allure dashboard carries the level it belongs to
process.env.ALLURE_LABEL_layer = 'Browser, development server'

// The end-to-end tests run against their own backend and a throw-away database,
// so they never touch backend/entries.db.
const API_PORT = 3181
const WEB_PORT = 5281
const DB_PATH = path.join(os.tmpdir(), 'organizeme-e2e.db')

// PW_CHANNEL=msedge (or chrome) uses an installed browser. Without it, Playwright uses its own
// Chromium, which is installed with `npx playwright install chromium`.
const channel = process.env.PW_CHANNEL || undefined

// The tools and their features. The axe scan, the layout measurements, the robustness checks and the
// tutorial pictures stay in Chromium.
const CORE_SPECS = /(notebook|drawing|todos|todos-due|code|states|calendar|links|quick-search|tools|welcome|shortcuts|failures|html-safety|resize|book-cover)\.spec\.js/

export default defineConfig({
  testDir: 'tests/e2e',
  // All tests share one backend and one database, so they run one after another
  workers: 1,
  fullyParallel: false,
  // The runners on GitHub are slower than a developer machine (Monaco in Firefox takes up to 15 seconds
  // to start), so waits are longer there. A test that only passes on its second try is reported as
  // "flaky" in the run, so it stays visible and does not hide.
  timeout: process.env.CI ? 60_000 : 30_000,
  expect: { timeout: process.env.CI ? 15_000 : 5_000 },
  retries: process.env.CI ? 1 : 0,
  // On GitHub Actions the failed tests also show up as annotations on the run
  reporter: [['list'], ['allure-playwright', { resultsDir: 'allure-results', suiteTitle: false }], ...(process.env.CI ? [['github']] : []), ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    viewport: { width: 1400, height: 820 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  projects: [
    // The full suite runs in Chromium
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1400, height: 820 }, channel } },
    // Firefox and WebKit run the specs that exercise the app itself. The axe scan, the layout
    // measurements, and the robustness checks use Chromium tooling or Chromium-specific numbers.
    // Run them with: npm run test:e2e:browsers
    { name: 'firefox', testMatch: CORE_SPECS, use: { ...devices['Desktop Firefox'], viewport: { width: 1400, height: 820 } } },
    { name: 'webkit', testMatch: CORE_SPECS, use: { ...devices['Desktop Safari'], viewport: { width: 1400, height: 820 } } }
  ],
  webServer: [
    {
      command: 'node server.js',
      cwd: '../backend',
      url: `http://localhost:${API_PORT}/todos`,
      env: { PORT: String(API_PORT), DB_PATH },
      reuseExistingServer: false,
      timeout: 30_000
    },
    {
      command: `npx vite --port ${WEB_PORT} --strictPort`,
      url: `http://localhost:${WEB_PORT}`,
      env: { VITE_API_BASE: `http://localhost:${API_PORT}` },
      reuseExistingServer: false,
      timeout: 60_000
    }
  ]
})
