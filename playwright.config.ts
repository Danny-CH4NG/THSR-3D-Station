import { defineConfig, devices } from '@playwright/test';

// Node's `process` without pulling @types/node into the app's tsconfig.
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};

/**
 * E2E smoke tests for the digital-twin demo. Runs against the Vite dev server
 * (reused when already running). WebGL is provided by SwiftShader in headless
 * Chromium, so frame rates are low; tests assert behaviour, not performance.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 180_000,
  expect: { timeout: 60_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  outputDir: 'test-results',
  use: {
    baseURL: 'http://localhost:5173',
    viewport: { width: 1600, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: {
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    },
  },
  // Uses the locally installed Chrome (no Playwright browser download needed);
  // override with PW_CHANNEL=msedge or PW_CHANNEL=chromium.
  projects: [
    {
      name: 'chrome',
      use: { ...devices['Desktop Chrome'], channel: env.PW_CHANNEL ?? 'chrome', viewport: { width: 1600, height: 900 } },
    },
  ],
  webServer: {
    command: 'pnpm dev',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
