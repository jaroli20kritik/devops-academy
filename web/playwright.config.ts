import { defineConfig } from "@playwright/test";

/**
 * Browser tests production build (vite preview) ke against chalte hain.
 * Browser: CHROME_PATH env var (jaise /usr/bin/google-chrome) ya Playwright ka apna Chromium
 * (`npx playwright install chromium` pehle chalao).
 */
export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:4174",
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ["--no-proxy-server"] } : {},
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1366, height: 860 } } },
    { name: "mobile", use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
  webServer: {
    command: "npx vite preview --port 4174 --strictPort --bypass-lock",
    url: "http://localhost:4174",
    reuseExistingServer: false,
    stderr: "ignore",
  },
});
