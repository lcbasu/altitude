import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 240_000,
  fullyParallel: false,
  workers: 1,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: process.env.BASE_URL ?? "http://localhost:4317",
    viewport: { width: 1600, height: 900 },
    // Locally use the installed Chrome; CI installs Playwright's Chromium.
    channel: process.env.CI ? undefined : "chrome",
    trace: "retain-on-failure",
  },
  // BASE_URL=https://altitude-combine.pages.dev npx playwright test tests/e2e/loop.spec.ts  runs against production.
  webServer: process.env.BASE_URL ? undefined : { command: "npx vite build && npx vite preview --port 4317 --strictPort", url: "http://localhost:4317", reuseExistingServer: !process.env.CI, timeout: 60_000 },
});
