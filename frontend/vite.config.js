import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'

// Every result in the Allure dashboard carries the level it belongs to
process.env.ALLURE_LABEL_layer = 'Unit and component'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    // The devtools overlay needs a real browser and only slows the tests down
    ...(process.env.VITEST ? [] : [vueDevTools()]),
  ],
  server: {
    // 5173 (Vite's default) and 5174 are taken by other projects on this machine. strictPort stops
    // Vite from silently picking another port, so the address stays the same on every start.
    port: 5391,
    strictPort: true
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    },
  },
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.js'],
    setupFiles: ['tests/unit/setup.js', 'allure-vitest/setup'],
    // Results for the Allure dashboard, next to the list in the terminal
    reporters: ['default', ['allure-vitest/reporter', { resultsDir: 'allure-results' }]],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{js,vue}'],
      // The entry point only mounts the app and has nothing to test
      exclude: ['src/main.js'],
      reporter: ['text', 'html'],
      reportsDirectory: 'coverage'
    }
  }
})
