import { defineConfig, devices } from "@playwright/test";

/*
 * Escenarios críticos de punta a punta (Eje A) contra el sistema levantado con
 * `docker compose up`: web en :3000 y API en :8080.
 * Variables: E2E_BASE_URL, E2E_API_URL, E2E_OPERADOR_PASS, E2E_ADMIN_PASS.
 */
export default defineConfig({
  testDir: "./specs",
  timeout: 60_000,
  retries: 0, // sin reintentos: un test inestable tiene que fallar (criterio de 0 flaky)
  workers: 1,
  reporter: [["list"], ["html", { open: "never", outputFolder: "../../reportes/e2e" }]],
  use: {
    baseURL: process.env.E2E_BASE_URL || "http://localhost:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: process.env.E2E_CHROME_PATH ? { executablePath: process.env.E2E_CHROME_PATH } : {},
  },
  projects: [
    { name: "desktop-1280", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    { name: "mobile-360", use: { ...devices["Desktop Chrome"], viewport: { width: 360, height: 740 } }, grep: /@responsive/ },
  ],
});
