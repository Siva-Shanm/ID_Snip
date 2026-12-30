import { readFile } from 'node:fs/promises';
import { readJpeg } from '../../src/engine/metadata/jpeg';
import { readPng } from '../../src/engine/metadata/png';
import { add, expect, fixture, headLine, middleColour, open, save, tab, test, workerReady, type Site } from './helpers';
import type { Page } from '@playwright/test';

const face = fixture('astronaut.png');

for (const [label, id, width, height, dpi, max] of [
  ['India passport upload', 'in-passport-upload', 630, 810, 457, 200_000],
  ['Kuwait passport', 'kw-passport', 800, 1000, 508, 2_000_000],
  ['Kuwait Civil ID', 'kw-civil-id', 600, 900, 381, 2_000_000],
] as const) test(`${label}: photo to finished file`, async ({ page, site }) => {
  await open(page, site, label, face);
  await expect(headLine(page)).toContainText('Fits', { timeout: 20_000 });
  const { name, bytes } = await save(page);
  expect(name).toBe(`idsnip-${id}-${width}x${height}.jpg`);
  expect(readJpeg(bytes)).toEqual({ width, height, dpi, extras: [] });
  expect(bytes.length).toBeLessThanOrEqual(max);
});

test('India stays under 200 KB on the hardest photo there is', async ({ page, site }) => {
  await page.goto(site.url);
  const noise = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 1200; c.height = 1500;
    const x = c.getContext('2d')!, d = x.createImageData(1200, 1500);
    for (let i = 0; i < d.data.length; i++) d.data[i] = i % 4 === 3 ? 255 : Math.random() * 256;
    x.putImageData(d, 0, 0);
    return c.toDataURL('image/jpeg', 0.9).split(',')[1]!;
  });
  await open(page, site, 'India passport upload', { name: 'n.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(noise, 'base64') });
  await expect(page.getByText('Can’t find a face')).toBeVisible({ timeout: 20_000 });
  const { bytes } = await save(page);
  expect(readJpeg(bytes)).toMatchObject({ width: 630, height: 810 });
  expect(bytes.length).toBeLessThanOrEqual(200_000);
});

test('sideways photo is turned upright, and GPS and camera details are gone', async ({ page, site }) => {
  expect(readJpeg(new Uint8Array(await readFile(fixture('sideways-gps.jpg')))).extras).toContain('e1:Exif');
  await open(page, site, 'Kuwait passport', fixture('sideways-gps.jpg'));
  await expect(headLine(page)).toContainText('Fits', { timeout: 20_000 });
  await expect(page.getByLabel('Straighten')).toHaveValue(/^-?[0-3](\.\d)?$/);
  const { bytes } = await save(page);
  expect(readJpeg(bytes).extras).toEqual([]);
  expect(Buffer.from(bytes).includes('TestCam')).toBe(false);
});

test('HEIC opens, even from a file with the wrong name', async ({ page, site }) => {
  await open(page, site, 'India passport upload', { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: await readFile(fixture('astronaut.heic')) });
  await expect(headLine(page)).toContainText('Fits', { timeout: 25_000 });
});

test('Display P3 colours are converted to sRGB', async ({ page, site }) => {
  await open(page, site, 'Kuwait Civil ID', fixture('display-p3.png'));
  await tab(page, 'Export');
  await page.getByRole('radio', { name: 'PNG' }).click();
  const { bytes } = await save(page);
  expect(readPng(bytes)).toMatchObject({ width: 600, height: 900, dpi: 381 });
  // Worked out separately from the P3 and sRGB matrices, see SOURCES.txt.
  const got = await middleColour(page, bytes);
  [215, 93, 73].forEach((v, i) => expect(Math.abs(got[i]! - v), `${got}`).toBeLessThanOrEqual(3));
});

test('unsupported and damaged files get a plain explanation', async ({ page, site }) => {
  await page.goto(site.url);
  await page.getByRole('button', { name: 'Kuwait passport' }).click();
  await add(page, { name: 'a.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a....') });
  await expect(page.getByText('That file type isn’t supported')).toBeVisible();
  await add(page, { name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 1]) });
  await expect(page.getByText('This photo won’t open')).toBeVisible();
});

test('several faces: the person picks one', async ({ page, site }) => {
  await open(page, site, 'Kuwait passport', fixture('two-faces.jpg'));
  await page.getByRole('button', { name: 'Person 2' }).click({ timeout: 20_000 });
  await expect(headLine(page)).toContainText('Fits');
});

test('finds a small face in a big photo', async ({ page, site }) => {
  await page.goto(site.url);
  const far = await page.evaluate(async (b64) => {
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const c = document.createElement('canvas'); c.width = 3000; c.height = 4000;
    const x = c.getContext('2d')!; x.fillStyle = '#c8c8c3'; x.fillRect(0, 0, 3000, 4000); x.drawImage(img, 1700, 700, 900, 900);
    return c.toDataURL('image/jpeg', 0.9).split(',')[1]!;
  }, (await readFile(face)).toString('base64'));
  await open(page, site, 'Kuwait passport', { name: 'far.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(far, 'base64') });
  await expect(headLine(page)).toContainText('Fits', { timeout: 25_000 });
});

test('custom size with KB limits, kept for next time', async ({ page, site }) => {
  await page.goto(site.url);
  await page.getByRole('button', { name: /Custom size/ }).click();
  await page.getByLabel('Width').fill('3.5'); await page.getByLabel('Height').fill('4.5'); await page.getByLabel('Unit').selectOption('cm');
  await page.getByLabel('Largest file').fill('30'); await page.getByLabel('Name').fill('College ID');
  await expect(page.getByText('413 × 531 px')).toBeVisible();
  await page.getByRole('button', { name: 'Use this size' }).click();
  await add(page, face);
  await expect(headLine(page)).toBeVisible({ timeout: 20_000 });
  const { bytes } = await save(page);
  expect(readJpeg(bytes)).toMatchObject({ width: 413, height: 531, dpi: 300 });
  expect(bytes.length).toBeLessThanOrEqual(30_000);
  await page.goto(site.url);
  await expect(page.getByRole('button', { name: /^College ID/ })).toBeVisible();
});

test('impossible limits are reported, and can be overridden', async ({ page, site }) => {
  await page.goto(site.url);
  await page.getByRole('button', { name: /Custom size/ }).click();
  await page.getByLabel('Width').fill('2000'); await page.getByLabel('Height').fill('2000'); await page.getByLabel('Unit').selectOption('px');
  await page.getByLabel('Largest file').fill('2');
  await page.getByRole('button', { name: 'Use this size' }).click();
  await add(page, face);
  await tab(page, 'Export');
  await expect(page.getByText('over the 2 KB limit')).toBeVisible({ timeout: 25_000 });
  const { bytes } = await save(page, 'Save it anyway');
  expect(bytes.length).toBeGreaterThan(2000);
});

test('unlisted formats need a second tap', async ({ page, site }) => {
  await open(page, site, 'India passport upload', face);
  await tab(page, 'Export');
  await page.getByRole('radio', { name: 'PNG' }).click();
  await expect(page.getByText('PNG isn’t listed')).toBeVisible();
  await page.getByRole('button', { name: 'Use anyway' }).click();
  const { name } = await save(page, /Download|Save it anyway/);
  expect(name).toMatch(/\.png$/);
});

test('editing changes the export, and undo and redo work', async ({ page, site }) => {
  await open(page, site, 'Kuwait Civil ID', fixture('display-p3.png'));
  await expect(page.getByText('Can’t find a face')).toBeVisible({ timeout: 20_000 });
  const before = await middleColour(page, (await save(page)).bytes);
  await tab(page, 'Adjust');
  await page.getByLabel('Exposure').fill('60');
  await expect(page.getByText('Some offices don’t accept edited photos')).toBeVisible();
  const after = await middleColour(page, (await save(page)).bytes);
  expect(after[0]! + after[1]!).toBeGreaterThan(before[0]! + before[1]! + 20);
  await tab(page, 'Adjust');
  await page.getByRole('button', { name: 'Undo' }).click(); await expect(page.getByLabel('Exposure')).toHaveValue('0');
  await page.getByRole('button', { name: 'Redo' }).click(); await expect(page.getByLabel('Exposure')).toHaveValue('60');
  await page.getByRole('button', { name: 'Pick a grey or white spot' }).click();
  await page.getByRole('application').click();
  await expect(page.getByLabel('Warmth')).not.toHaveValue('0');
});

test('crop and head lines work from the keyboard, and blank areas block export', async ({ page, site }) => {
  await open(page, site, 'Kuwait passport', face);
  await expect(headLine(page)).toContainText('75%', { timeout: 20_000 });
  await page.getByRole('slider', { name: 'Top of head' }).focus();
  for (let i = 0; i < 14; i++) await page.keyboard.press('ArrowUp');
  await expect(headLine(page)).toContainText('82%');
  await page.getByRole('button', { name: 'Fit head to guides' }).click();
  await expect(headLine(page)).toContainText('75%');
  await page.getByRole('application').focus();
  for (let i = 0; i < 60; i++) await page.keyboard.press('-');
  await expect(page.getByText('The frame goes past the edge')).toBeVisible();
  await tab(page, 'Export');
  await expect(page.getByRole('button', { name: 'Download' })).toBeDisabled();
  await tab(page, 'Size');
  await page.getByRole('button', { name: 'Reset to auto' }).click();
  await expect(headLine(page)).toContainText('75%');
});

test('a photo that arrived first can be swapped or removed', async ({ page, site }) => {
  await open(page, site, 'Kuwait passport', face);
  await page.getByRole('button', { name: 'Back' }).click();
  await add(page, fixture('display-p3.png'));
  await expect(page.getByText('Can’t find a face')).toBeVisible({ timeout: 20_000 });
  await page.goBack(); await page.goBack();
  await page.getByRole('button', { name: 'Use a different photo' }).click();
  await expect(page.getByText('What’s the photo for?')).toBeVisible();
  await page.getByRole('button', { name: 'Kuwait Civil ID' }).click();
  await expect(page.getByText('Add a photo to get started.')).toBeVisible();
});

test('dragging moves the photo with the pointer', async ({ page, site }) => {
  await open(page, site, 'Kuwait passport', face);
  await expect(headLine(page)).toContainText('75%', { timeout: 20_000 });
  const chin = page.getByRole('slider', { name: 'Chin' }), was = (await chin.boundingBox())!;
  const c = (await page.getByRole('application').boundingBox())!, x = c.x + c.width / 2, y = c.y + c.height / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y - 20, { steps: 4 }); await page.mouse.up();
  await expect.poll(async () => Math.round((await chin.boundingBox())!.y - was.y)).toBe(-20);
});

test('finds the face on the page when the worker can’t', async ({ page, site }) => {
  await page.addInitScript(() => {
    const send = Worker.prototype.postMessage as (...a: unknown[]) => void;
    Worker.prototype.postMessage = function (this: Worker, m: { path?: string[] }, ...rest: unknown[]) {
      send.call(this, m.path?.[0] === 'findFaces' ? { ...m, path: ['missing'] } : m, ...rest);
    };
  });
  await open(page, site, 'Kuwait passport', face);
  await expect(headLine(page)).toContainText('75%', { timeout: 25_000 });
});

test('face finder download can fail and be retried', async ({ page, site, browserName }) => {
  test.skip(browserName !== 'chromium', 'needs routing inside service workers');
  await page.context().route('**/models/**', (r) => r.fulfill({ status: 200, body: 'broken' }));
  await open(page, site, 'Kuwait passport', face);
  await expect(page.getByText('The face finder didn’t load')).toBeVisible({ timeout: 20_000 });
  await page.context().unroute('**/models/**');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(headLine(page)).toBeVisible({ timeout: 20_000 });
});

test('paste button', async ({ page, site, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'clipboard permission can only be granted in Chromium');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(`${site.url}/import?source=shortcut`);
  await page.evaluate(() => navigator.clipboard.writeText('hello'));
  await page.getByRole('button', { name: 'Paste photo' }).click();
  await expect(page.getByText('There’s no photo to paste')).toBeVisible();
  await page.evaluate(async (b) => navigator.clipboard.write([new ClipboardItem({ 'image/png': await (await fetch(`data:image/png;base64,${b}`)).blob() })]), (await readFile(face)).toString('base64'));
  await page.getByRole('button', { name: 'Paste photo' }).click();
  await expect(page.getByText('Photo added. What’s it for?')).toBeVisible();
  await page.getByRole('button', { name: 'Kuwait passport' }).click();
  await expect(headLine(page)).toContainText('Fits', { timeout: 20_000 });
});

const share = (page: Page, count: number) => page.evaluate(async (count) => {
  const c = document.createElement('canvas'); c.width = 400; c.height = 500; c.getContext('2d');
  const blob = await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!)));
  const f = document.createElement('form'), i = document.createElement('input'), dt = new DataTransfer();
  f.method = 'POST'; f.action = '/share-target'; f.enctype = 'multipart/form-data'; i.type = 'file'; i.name = 'photo'; i.multiple = true;
  for (let n = 0; n < count; n++) dt.items.add(new File([blob], `${n}.png`, { type: 'image/png' }));
  i.files = dt.files; f.append(i); document.body.append(f); f.submit();
}, count);
const stored = (page: Page) => page.evaluate(() => new Promise((ok) => {
  const r = indexedDB.open('idsnip');
  r.onsuccess = () => { const q = r.result.transaction('share').objectStore('share').count(); q.onsuccess = () => { r.result.close(); ok(q.result); }; };
}));

test('Android share, online and offline, never reaches the host', async ({ page, site, browserName }) => {
  test.skip(browserName !== 'chromium', 'share target only exists in Chromium');
  await page.goto(site.url); await workerReady(page);
  await share(page, 2);
  await expect(page.getByText('2 photos were shared. Using the first one.')).toBeVisible();
  expect(await stored(page)).toBe(0);
  await site.stop();
  await page.goto(site.url); await share(page, 1);
  await expect(page.getByText('Photo added. What’s it for?')).toBeVisible();
  expect(site.posts).toEqual([]);
});

async function setUpOffline(page: Page, site: Site) {
  // Firefox waits for an answer to its storage prompt. The download mustn't.
  await page.addInitScript(() => { navigator.storage.persist = () => new Promise(() => undefined); });
  await page.goto(site.url); await workerReady(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Set up offline use' }).click();
  await expect(page.getByText('Everything’s saved on this device')).toBeVisible({ timeout: 30_000 });
}
test('everything works with the server gone, once set up', async ({ page, site, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright WebKit has no service worker storage to rely on');
  await setUpOffline(page, site);
  await site.stop();
  await open(page, site, 'India passport upload', fixture('astronaut.heic'));
  await expect(headLine(page)).toContainText('Fits', { timeout: 25_000 });
  expect(readJpeg((await save(page)).bytes)).toMatchObject({ width: 630, height: 810, dpi: 457 });
  await page.goto(site.url);
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByText('Everything’s saved on this device')).toBeVisible();
  await page.getByRole('button', { name: 'Clear saved data' }).click();
  await expect(page.getByText('Not fully saved yet.')).toBeVisible();
});
