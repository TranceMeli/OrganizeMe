import { defineConfig } from 'allure'

// The Allure report of OrganizeMe. `npm run test:report` runs the suites and builds it together with the
// dashboard pages (scripts/test-dashboard.mjs). The history file gives the trend between runs.
export default defineConfig({
  name: 'OrganizeMe tests',
  output: './allure-report',
  historyPath: './allure-history.jsonl',
  plugins: {
    awesome: {
      options: {
        reportName: 'OrganizeMe tests',
        singleFile: false,
        reportLanguage: 'en',
        // Tests are grouped by their level first, then by file
        groupBy: ['layer', 'suite']
      }
    }
  }
})
