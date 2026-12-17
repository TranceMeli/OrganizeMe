import { defineConfig } from 'allure'

// The Allure dashboard of OrganizeMe. `npm run test:allure` runs the suites and builds it,
// `npm run allure:open` shows it. The history file lets the dashboard draw the trend between runs.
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
    },
    // The charts page: results by status and severity, durations, and the trend over runs
    dashboard: {
      options: { reportName: 'OrganizeMe dashboard' }
    }
  }
})
