import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

const local = '/opt/pw-browsers/chromium'; // preinstalled in the cloud container
const chromium = existsSync(local) ? { launchOptions: { executablePath: local } } : {};
export default defineConfig({
  testDir: 'tests/e2e', fullyParallel: true, timeout: 120_000, forbidOnly: !!process.env.CI, reporter: 'list',
  workers: process.env.CI ? 2 : 4,
  projects: [
    { name: 'chromium-phone', use: { ...devices['Pixel 7'], viewport: { width: 360, height: 740 }, ...chromium } },
    { name: 'chromium-desktop', use: { ...devices['Desktop Chrome'], ...chromium } },
    // Closer to a normal desktop Firefox: colour profiles on, and WebGL, which it only has with a window.
    // Without a screen, run it through xvfb-run. The last setting stops saved WebP files from also opening in a new tab,
    // which hides the download from the test. In normal Firefox they're saved and opened.
    { name: 'firefox', use: { ...devices['Desktop Firefox'], headless: false, launchOptions: { firefoxUserPrefs: { 'gfx.color_management.mode': 2, 'webgl.force-enabled': true, 'browser.download.viewableInternally.enabledTypes': '' } } } },
    // Not the same as Safari on a real iPhone.
    { name: 'webkit-phone', use: devices['iPhone 13 Pro'] },
  ],
});
