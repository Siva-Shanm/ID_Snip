// Times the PRD 9.8 targets in the built app. `node scripts/measure.mjs [cpu slowdown]`. A slowed-down computer isn't a phone.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { start } from './serve.mjs';

const slow = Number(process.argv[2] ?? 1), site = await start(), local = '/opt/pw-browsers/chromium';
const browser = await chromium.launch(existsSync(local) ? { executablePath: local } : {});
const row = (name, list) => { const s = list.toSorted((a, b) => a - b); console.log(`${name.padEnd(34)} median ${String(Math.round(s[s.length >> 1])).padStart(5)} ms   worst ${Math.round(s.at(-1))} ms   (${s.length} runs)`); };
const fresh = async (net) => {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 760 } })).newPage(), cdp = await page.context().newCDPSession(page);
  if (slow > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
  if (net) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 70, downloadThroughput: 9e6 / 8, uploadThroughput: 3e6 / 8 });
  return page;
};
console.log(`CPU slowed ${slow}x (page only: browsers don't slow workers down)`);
const first = [];
for (let i = 0; i < 5; i++) { const p = await fresh(true), t = Date.now(); await p.goto(site.url, { waitUntil: 'commit' }); await p.getByRole('button', { name: 'Kuwait passport' }).waitFor(); first.push(Date.now() - t); await p.context().close(); }
row('First visit, 9 Mbps 4G', first);

const page = await fresh(), face = join(import.meta.dirname, '../tests/fixtures/astronaut.png');
await page.goto(site.url);
// A real 12 MP JPG, made from the test portrait.
const big = Buffer.from(await page.evaluate(async (b64) => {
  const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
  const c = document.createElement('canvas'); c.width = 3000; c.height = 4000; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 3000, 4000);
  for (let i = 0; i < 20000; i++) { x.fillStyle = `rgba(${i % 255},${(i * 7) % 255},${(i * 13) % 255},.05)`; x.fillRect(Math.random() * 3000, Math.random() * 4000, 40, 40); }
  return c.toDataURL('image/jpeg', 0.92).split(',')[1];
}, (await (await import('node:fs/promises')).readFile(face)).toString('base64')), 'base64');
const open = [], find = [], save = [];
for (let i = 0; i < 4; i++) {
  await page.goto(site.url); await page.getByRole('button', { name: 'India passport upload' }).click();
  await page.locator('input[type=file]').last().setInputFiles({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: big });
  const t = Date.now(); await page.getByRole('navigation').waitFor(); open.push(Date.now() - t);
  await page.getByText(/Head is/).waitFor(); if (i) find.push(Date.now() - t - open.at(-1)); // the first one includes the download
  const cancel = page.getByRole('button', { name: 'Cancel' }); await page.waitForTimeout(400); if (await cancel.isVisible()) await cancel.click();
  const t2 = Date.now(); await page.getByRole('navigation').getByRole('button', { name: 'Save' }).click(); await page.getByAltText('The finished photo').waitFor(); save.push(Date.now() - t2);
}
row('Open a 12 MP JPG', open); row('Find the face, loaded and ready', find); row('Save at a target KB', save);
await page.getByRole('navigation').getByRole('button', { name: 'Light' }).click();
const drag = (el, from) => el.evaluate(async (el, from) => {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set, times = [];
  for (let i = 0; i < 30; i++) { const t = performance.now(); set.call(el, String(from + i)); el.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((ok) => requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = ok; c.port2.postMessage(0); })); times.push(performance.now() - t); }
  return times;
}, from);
row('Light slider to screen', await drag(page.getByLabel('Exposure'), -15));
const until = async (name) => { const b = page.getByRole('button', { name }).first(), t = Date.now(); await b.click(); await page.waitForFunction((e) => e.getAttribute('aria-pressed') === 'true', await b.elementHandle(), { timeout: 60000 }); return Date.now() - t; };
await page.getByRole('navigation').getByRole('button', { name: 'Background' }).click(); row('Cut out the person', [await until(/^White/)]);
await page.getByRole('navigation').getByRole('button', { name: 'Coat' }).click(); await page.getByRole('button', { name: 'Show anyway' }).click(); row('Fit a coat, first time', [await until(/Suit and tie/)]);
await page.waitForTimeout(1000); row('Coat slider to screen', await drag(page.getByLabel('Coat size'), 90));
await browser.close(); await site.stop();
