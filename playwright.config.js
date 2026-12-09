// Oberflächentests im Demo-Modus (?test): echte Klicks im Browser, ohne Bluesky-Konto.
import { defineConfig, devices } from '@playwright/test';

const PORT = 5199;

// Lokal genügt ein installiertes Edge oder Chrome (kein Browser-Download nötig).
// In CI lädt `npx playwright install chromium` den mitgelieferten Browser.
const channel = process.env.CI ? undefined : (process.env.PW_CHANNEL || (process.platform === 'win32' ? 'msedge' : 'chrome'));

export default defineConfig({
    testDir: 'e2e',
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 1 : 0,
    reporter: process.env.CI ? [['github'], ['list']] : 'list',
    use: {
        baseURL: `http://127.0.0.1:${PORT}`,
        locale: 'de-DE',
        trace: 'retain-on-failure'
    },
    projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel } }],
    webServer: {
        command: `npx vite --port ${PORT} --strictPort --host 127.0.0.1`,
        url: `http://127.0.0.1:${PORT}`,
        reuseExistingServer: !process.env.CI,
        timeout: 60_000
    }
});
