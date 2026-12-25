import { defineConfig } from '@playwright/test'

// System Chrome only; no browser downloads. The demo backend runs in a
// private vite server under /smoke/ so a configured proxy is never touched.
export default defineConfig({
  testDir: './e2e',
  use: {
    channel: 'chrome',
    baseURL: 'http://127.0.0.1:8099/smoke/'
  },
  webServer: {
    command: 'npm run dev:demo -- --port 8099',
    env: { PUBLIC_PATH: '/smoke/' },
    url: 'http://127.0.0.1:8099/smoke/',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000
  }
})
