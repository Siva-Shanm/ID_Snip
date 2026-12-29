// Desktop Chromium only. This says nothing about how iPhones or real Android phones behave.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { start } from './serve.mjs';
let playwright;
try { playwright = await import('playwright'); } catch { playwright = createRequire(import.meta.url)('playwright'); }
const chromium = playwright.chromium ?? playwright.default.chromium;

const photo = join(import.meta.dirname, 'fixtures/astronaut.png');
const shots = join(import.meta.dirname, '../.models-cache/shots');
await mkdir(shots, { recursive: true });
const browser = await chromium.launch();
let failed = 0;

async function test(name, fn) {
  const site = await start();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: site.url });
  const outside = [];
  ctx.on('request', (r) => { if (!/^(blob|data):/.test(r.url()) && new URL(r.url()).origin !== site.url) outside.push(r.url()); });
  const page = await ctx.newPage();
  const t = Date.now();
  let log = '';
  try {
    await fn({ page, ctx, site, outside });
    console.log(`ok   ${name} (${Date.now() - t} ms)`);
  } catch (e) { failed++; console.log(`FAIL ${name}\n${e.message}`); log = await page.locator('#log').textContent().catch(() => ''); }
  if (log) console.log(log);
  await ctx.close(); await site.stop();
}
const logged = (page, re, timeout = 60000) => page.waitForFunction(
  ([s, f]) => new RegExp(s, f).test(document.getElementById('log')?.textContent), [re.source, re.flags], { timeout });
const text = (page) => page.locator('#log').textContent();
const controlled = (page) => page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 });

// A big sideways JPEG: 48 MP with an EXIF orientation tag of 6.
async function bigJpeg(page) {
  const b64 = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 8000; c.height = 6000;
    const x = c.getContext('2d'); x.fillStyle = '#987'; x.fillRect(0, 0, 8000, 6000);
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.8));
    return new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(blob); });
  });
  const jpg = Buffer.from(b64, 'base64');
  const exif = Buffer.from('ffe10022457869660000' + '4d4d002a00000008' + '0001' + '011200030000000100060000' + '00000000', 'hex');
  return Buffer.concat([jpg.subarray(0, 2), exif, jpg.subarray(2)]);
}
const share = (page, count) => page.evaluate(async (count) => {
  const f = document.createElement('form');
  f.method = 'POST'; f.action = '/share-target'; f.enctype = 'multipart/form-data';
  const i = document.createElement('input'); i.type = 'file'; i.name = 'photo'; i.multiple = true;
  const blob = await new Promise((ok) => { const c = document.createElement('canvas'); c.width = 40; c.height = 50; c.getContext('2d'); c.toBlob(ok); });
  const dt = new DataTransfer();
  for (let n = 0; n < count; n++) dt.items.add(new File([blob], `${n}.png`, { type: 'image/png' }));
  i.files = dt.files; f.append(i); document.body.append(f); f.submit();
}, count);

await Promise.all([
  test('paste button reads an image from the clipboard', async ({ page, site, outside }) => {
    await page.goto(`${site.url}/import?source=shortcut`);
    const b64 = (await readFile(photo)).toString('base64');
    await page.evaluate(async (b) => {
      const blob = await (await fetch(`data:image/png;base64,${b}`)).blob();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    }, b64);
    await page.click('#paste');
    await logged(page, /decoded: 512 x 512/);
    assert.deepEqual(outside, []);
  }),
  test('48 MP sideways JPEG is rotated and scaled; corrupt file is reported', async ({ page, site }) => {
    await page.goto(`${site.url}/import`);
    await page.setInputFiles('#file', { name: 'big.jpg', mimeType: 'image/jpeg', buffer: await bigJpeg(page) });
    await logged(page, /decoded: 6000 x 8000 \(48\.0 MP\), working copy 3000 x 4000/);
    assert.match(await text(page), /"exif":true.*"height":6000,"width":8000/);
    await page.setInputFiles('#file', { name: 'bad.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([0xff, 0xd8, 0xff]) });
    await logged(page, /could not decode/);
  }),
  test('share target online, then offline; photo never reaches the server', async ({ page, site }) => {
    await page.goto(site.url); await controlled(page);
    await share(page, 2); await page.waitForURL('**/import?source=share');
    await logged(page, /Android share, 2 file\(s\)[\s\S]*decoded: 40 x 50/);
    await page.reload(); await logged(page, /no photo was received/); // temporary copy is gone
    await page.click('#clear'); await site.stop();
    await share(page, 1); await page.waitForURL('**/import?source=share');
    await logged(page, /Android share, 1 file\(s\)[\s\S]*decoded: 40 x 50/);
    assert.deepEqual(site.posts, []);
  }),
  ...['0.10.35', '1.5.0'].flatMap((lib) => ['CPU', 'GPU'].map((delegate) =>
    test(`face detection ${lib} ${delegate}, idle past the 60 s telemetry timer`, async ({ page, site, outside }) => {
      await page.clock.install(); // time runs normally until fastForward
      await page.goto(`${site.url}/vision`);
      await page.selectOption('#lib', lib); await page.selectOption('#delegate', delegate);
      await page.setInputFiles('#file', photo);
      await logged(page, /blink|FAILED/);
      assert.match(await text(page), /faces: 1/);
      await page.clock.fastForward(65000);
      // 1.5.0 is the control: if its attempt isn't caught, this check proves nothing.
      if (lib === '1.5.0') await logged(page, /BLOCKED by CSP: connect-src https:\/\/odml/);
      else await page.waitForTimeout(3000);
      const log = await text(page);
      console.log(`     ${lib} ${delegate}: ${log.match(/loaded.*|detect ms.*/g).join(' | ')} | CSP blocks: ${(log.match(/BLOCKED.*/g) ?? ['none']).join('; ')}`);
      if (lib === '0.10.35') assert.doesNotMatch(log, /BLOCKED/);
      await page.locator('#view').screenshot({ path: join(shots, `face-${lib}-${delegate}.png`) });
      assert.deepEqual(outside, []);
    }))),
]);
// One at a time: these are heavy, and timings would be meaningless in parallel.
await test('MODNet, all three sizes, then offline', async ({ page, site, outside }) => {
  await page.goto(site.url); await controlled(page);
  await page.goto(`${site.url}/modnet`);
  for (const model of ['q8', 'fp16', 'full']) {
    await page.selectOption('#model', model); await page.selectOption('#bg', '#4a90d9');
    if (model === 'q8') await page.setInputFiles('#file', photo); else await page.click('#run');
    await logged(page, new RegExp(`MODNet ${model}[\\s\\S]*(run 1:.*total|FAILED)`));
    const log = await text(page);
    assert.doesNotMatch(log, /FAILED|BLOCKED/);
    console.log(`     ${model}: ${log.trim().split('\n').at(-1)}`);
    await page.waitForFunction(() => !document.getElementById('run').disabled);
    await page.locator('#view').screenshot({ path: join(shots, `modnet-${model}.png`) });
  }
  await site.stop(); await page.reload();
  await page.click('#clear'); await page.setInputFiles('#file', photo);
  await logged(page, /run 1:.*total/);
  assert.deepEqual(outside, []);
});
await test('a page killed mid-run is reported on the next load', async ({ page, site }) => {
  await page.goto(`${site.url}/modnet`);
  await page.evaluate(() => localStorage.setItem('m0-running', 'MODNet q8, run 3 of 5'));
  await page.reload(); await logged(page, /PAGE DIED during: MODNet q8, run 3 of 5/);
});
await browser.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
