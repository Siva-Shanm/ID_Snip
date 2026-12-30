// Temporary: finds out why Playwright's Firefox stops drawing once a WebP is on screen.
import { firefox } from '@playwright/test';
import { fixture, test } from './helpers';
import type { Page } from '@playwright/test';

const frames = (page: Page) => Promise.race([
  page.evaluate(() => new Promise<string>((ok) => { let n = 0; const t = performance.now(); const f = () => (++n > 10 ? ok(`10 frames in ${Math.round(performance.now() - t)} ms`) : requestAnimationFrame(f)); requestAnimationFrame(f); setTimeout(() => ok(`STALLED at ${n}, ${document.visibilityState}`), 4000); })),
  new Promise<string>((ok) => setTimeout(() => ok('page not answering'), 8000)),
]);
const PREFS = { none: {}, colour: { 'gfx.color_management.mode': 2 }, webgl: { 'webgl.force-enabled': true }, both: { 'gfx.color_management.mode': 2, 'webgl.force-enabled': true } };
for (const [name, firefoxUserPrefs] of Object.entries(PREFS)) {
  test(`webp with prefs: ${name}`, async ({ site, browserName }) => {
    test.skip(browserName !== 'firefox');
    const b = await firefox.launch({ headless: false, firefoxUserPrefs });
    for (const type of ['image/jpeg', 'image/webp']) {
      const p = await b.newPage();
      await p.goto(`${site.url}/icons/`);
      const got = await p.evaluate(async (t) => { const c = document.createElement('canvas'); c.width = c.height = 300; const x = c.getContext('2d')!; x.fillStyle = 'red'; x.fillRect(0, 0, 200, 90); const blob = await new Promise<Blob>((ok) => c.toBlob((v) => ok(v!), t)); const i = new Image(); i.src = URL.createObjectURL(blob); document.body.append(i); await i.decode().catch(() => undefined); return `${blob.type} ${blob.size} ${i.naturalWidth}`; }, type);
      console.log('DIAG', name, 'plain', got, await frames(p));
      await p.close();
    }
    const p = await b.newPage();
    p.on('console', (m) => console.log('DIAG console', m.text().slice(0, 150)));
    await p.goto(site.url);
    await p.getByRole('button', { name: 'Make a photo file smaller' }).click();
    await p.locator('input[type=file]').last().setInputFiles(fixture('astronaut.png'));
    await p.getByText('→').waitFor({ timeout: 15_000 }).catch(() => console.log('DIAG no result'));
    console.log('DIAG', name, 'app', await frames(p));
    await b.close();
  });
}
