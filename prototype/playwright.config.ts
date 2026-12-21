import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
export default defineConfig({
  testDir: "tests",
  use: {
    browserName: process.env.QA_WEBKIT ? "webkit" : "chromium",
    launchOptions: process.env.QA_WEBKIT
      ? {}
      : {
          executablePath:
            process.env.CHROMIUM_PATH ||
            (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
        },
    reducedMotion: "reduce",
    viewport: { width: 1280, height: 900 },
    actionTimeout: 4000,
  },
  workers: 2,
  reporter: "line",
});
