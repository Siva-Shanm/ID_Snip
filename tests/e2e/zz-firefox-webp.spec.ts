// Temporary: finds out where Playwright's Firefox stops answering in the WebP tests.
import type { Page } from '@playwright/test';
import { fixture, test } from './helpers';

const within = <T>(p: Promise<T>, ms: number) => Promise.race([p.then((v) => v as T | string, (e: Error) => `error: ${e.message.split('\n')[0]!.slice(0, 90)}`), new Promise<string>((ok) => setTimeout(() => ok('NO ANSWER'), ms))]);
const frames = (page: Page) => within(page.evaluate(() => new Promise<string>((ok) => { let n = 0; const t = performance.now(); const f = () => (++n > 10 ? ok(`${Math.round(performance.now() - t)}ms ${document.visibilityState}`) : requestAnimationFrame(f)); requestAnimationFrame(f); setTimeout(() => ok(`STALLED at ${n} ${document.visibilityState}`), 3000); })), 5000);
const upload = async (page: Page, url: string, file: string) => { await page.goto(url); await page.getByRole('button', { name: 'Make a photo file smaller' }).click(); await page.locator('input[type=file]').last().setInputFiles(fixture(file)); };
const ready = (page: Page) => within(page.getByText('→').waitFor({ timeout: 9000 }), 10_000);
const radio = (page: Page) => within(page.getByRole('radio', { name: 'Don’t touch the picture' }).click({ timeout: 4000 }).then(() => 'clicked'), 5000);
const press = async (page: Page) => {
  const event = within(page.waitForEvent('download', { timeout: 5000 }).then((d) => d.suggestedFilename()), 6000);
  const click = await within(page.getByRole('button', { name: 'Download' }).click({ timeout: 4000 }).then(() => 'clicked'), 5000);
  return `click=${click} event=${await event} pages=${page.context().pages().length}`;
};
const variants: Record<string, (page: Page, url: string, log: (s: string, v: unknown) => void) => Promise<void>> = {
  'png, click at once': async (p, u, log) => { await upload(p, u, 'astronaut.png'); log('radio', await radio(p)); log('frames', await frames(p)); },
  'png, wait, click': async (p, u, log) => { await upload(p, u, 'astronaut.png'); await ready(p); log('radio', await radio(p)); log('frames', await frames(p)); },
  'webp download': async (p, u, log) => { await upload(p, u, 'astronaut.png'); await ready(p); log('press', await press(p)); log('frames', await frames(p)); log('radio', await radio(p)); },
  'jpg download, then png': async (p, u, log) => { await upload(p, u, 'sideways-gps.jpg'); await ready(p); log('press', await press(p)); log('frames', await frames(p)); await upload(p, u, 'astronaut.png'); log('frames', await frames(p)); await ready(p); log('frames', await frames(p)); log('radio', await radio(p)); },
};
for (const [name, run] of Object.entries(variants)) {
  test(name, async ({ page, site, browserName }) => {
    test.skip(browserName !== 'firefox');
    page.on('console', (m) => console.log('DIAG', name, 'console:', m.text().slice(0, 140)));
    page.on('pageerror', (e) => console.log('DIAG', name, 'pageerror:', e.message));
    page.on('crash', () => console.log('DIAG', name, 'CRASH'));
    await run(page, site.url, (s, v) => console.log('DIAG', name, '|', s, v));
  });
}
