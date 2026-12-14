import { defineConfig } from "@playwright/test";

const port = 3100;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./e2e",
  workers: 2,
  outputDir: "./test-results/playwright",
  use: {
    baseURL,
    channel: "chrome",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "390px", use: { viewport: { width: 390, height: 844 } } },
    { name: "1440px", use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: `corepack pnpm start --hostname 127.0.0.1 --port ${port}`,
    url: baseURL,
    reuseExistingServer: false,
  },
});
