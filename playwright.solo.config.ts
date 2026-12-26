import { defineConfig } from "@playwright/test";
import base from "./playwright.config.js";

export default defineConfig({
  ...base,
  testDir: "./tests",
  testMatch: ["**/e2e/html-widget.spec.ts", "**/solo/*.spec.ts"],
  fullyParallel: false,
  workers: 1,
  use: {
    ...base.use,
    baseURL: "http://127.0.0.1:4178",
  },
  webServer: {
    command: "python3 deploy/solo/serve.py --dist dist",
    url: "http://127.0.0.1:4178/",
    reuseExistingServer: false,
  },
});
