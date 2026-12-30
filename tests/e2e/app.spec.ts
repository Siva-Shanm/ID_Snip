import AxeBuilder from '@axe-core/playwright';
import { readFile } from 'node:fs/promises';
import { readJpeg } from '../../src/engine/metadata/jpeg';
import { readPng } from '../../src/engine/metadata/png';
import { press, add, expect, fixture, headLine, middleColour, open, save, tab, test, workerReady, type Site } from './helpers';
import { readWebp } from '../../src/engine/metadata/clean';
import type { Page } from '@playwright/test';

const face = fixture('astronaut.png');

for (const [label, id, width, height, dpi, max] of [
  ['India passport upload', 'in-passport-upload', 630, 810, 457, 200_000],
  ['Kuwait passport', 'kw-passport', 480, 600, 305, 2_000_000],
  ['Kuwait Civil ID', 'kw-civil-id', 500, 750, 317, 2_000_000],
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
  await tab(page, 'Save');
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
  await page.getByRole('button', { name: /Another size/ }).click();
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

test('impossible limits are reported, and the file can still be saved', async ({ page, site }) => {
  await page.goto(site.url);
  await page.getByRole('button', { name: /Another size/ }).click();
  await page.getByLabel('Width').fill('2000'); await page.getByLabel('Height').fill('2000'); await page.getByLabel('Unit').selectOption('px');
  await page.getByLabel('Largest file').fill('2');
  await page.getByRole('button', { name: 'Use this size' }).click();
  await add(page, face);
  await tab(page, 'Save');
  await expect(page.getByText('over the 2 KB limit')).toBeVisible({ timeout: 25_000 });
  const { bytes } = await save(page);
  expect(bytes.length).toBeGreaterThan(2000);
});

test('unlisted formats need a second tap', async ({ page, site }) => {
  await open(page, site, 'India passport upload', face);
  await tab(page, 'Save');
  await page.getByRole('radio', { name: 'PNG' }).click();
  await expect(page.getByText('PNG isn’t listed')).toBeVisible();
  await page.getByRole('button', { name: 'Use anyway' }).click();
  const { name } = await save(page);
  expect(name).toMatch(/\.png$/);
});

test('editing changes the export, and undo and redo work', async ({ page, site }) => {
  await open(page, site, 'Kuwait Civil ID', fixture('display-p3.png'));
  await expect(page.getByText('Can’t find a face')).toBeVisible({ timeout: 20_000 });
  const before = await middleColour(page, (await save(page)).bytes);
  await tab(page, 'Light');
  await page.getByLabel('Exposure').fill('60');
  await expect(page.getByText('Some offices don’t accept edited photos')).toBeVisible();
  const after = await middleColour(page, (await save(page)).bytes);
  expect(after[0]! + after[1]!).toBeGreaterThan(before[0]! + before[1]! + 20);
  await tab(page, 'Light');
  await page.getByRole('button', { name: 'Undo' }).click(); await expect(page.getByLabel('Exposure')).toHaveValue('0');
  await page.getByRole('button', { name: 'Redo' }).click(); await expect(page.getByLabel('Exposure')).toHaveValue('60');
  await page.getByRole('button', { name: 'Fix colour cast' }).click();
  await page.getByRole('application').click();
  await expect(page.getByLabel('Warmth')).not.toHaveValue('0');
});

test('crop and head lines work from the keyboard, and blank areas can still be saved', async ({ page, site }) => {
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
  await tab(page, 'Check');
  await expect(page.getByText('so part of it is empty')).toBeVisible();
  expect(readJpeg((await save(page)).bytes)).toMatchObject({ width: 800, height: 1000 });
  await tab(page, 'Size');
  await page.getByRole('button', { name: 'Reset to auto' }).click();
  await expect(headLine(page)).toContainText('75%');
});

test('a photo that arrived first can be swapped or removed', async ({ page, site }) => {
  await open(page, site, 'Kuwait passport', face);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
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

const job = async (page: Page, site: Site, name: string, file: string | { name: string; mimeType: string; buffer: Buffer }) => {
  await page.goto(site.url);
  await page.getByRole('button', { name }).click();
  await add(page, file);
};
const download = async (page: Page) => {
  const b = page.getByRole('button', { name: 'Download' });
  await expect(b).toBeEnabled({ timeout: 40_000 });
  const [d] = await Promise.all([page.waitForEvent('download'), press(page, b)]);
  return { name: d.suggestedFilename(), bytes: new Uint8Array(await readFile((await d.path())!)) };
};
/** Every pixel of an image file, as the browser decodes it. */
const pixels = (page: Page, bytes: Uint8Array) => page.evaluate(async (b64) => {
  const b = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob()), c = document.createElement('canvas');
  c.width = b.width; c.height = b.height;
  const x = c.getContext('2d')!; x.drawImage(b, 0, 0);
  const d = x.getImageData(0, 0, b.width, b.height).data, hash = new Uint8Array(await crypto.subtle.digest('SHA-256', d));
  return { hash: [...hash].join(), corner: [...d.slice(0, 4)], width: b.width, height: b.height };
}, Buffer.from(bytes).toString('base64'));

test('compress: leaves the picture alone and removes location', async ({ page, site }) => {
  await job(page, site, 'Make a photo file smaller', fixture('sideways-gps.jpg'));
  await page.getByRole('radio', { name: 'Don’t touch the picture' }).click();
  const jpg = (await download(page)).bytes, before = new Uint8Array(await readFile(fixture('sideways-gps.jpg')));
  expect(readJpeg(jpg).extras).toEqual(['e1:Exif']); expect(Buffer.from(jpg).includes('TestCam')).toBe(false);
  expect(jpg.length).toBeLessThan(before.length);
  expect(await pixels(page, jpg)).toEqual(await pixels(page, before)); // same way up as well
  await job(page, site, 'Make a photo file smaller', face);
  await page.getByRole('radio', { name: 'Don’t touch the picture' }).click();
  const png = (await download(page)).bytes, original = new Uint8Array(await readFile(face));
  expect(png.length).toBeLessThanOrEqual(original.length);
  expect(await pixels(page, png)).toEqual(await pixels(page, original));
});

test('compress: a big photo meets a KB limit and keeps its dimensions', async ({ page, site }) => {
  await page.goto(site.url);
  const big = await page.evaluate(async (b64) => {
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const c = document.createElement('canvas'); c.width = 3000; c.height = 2400;
    const x = c.getContext('2d')!; x.drawImage(img, 0, 0, 3000, 2400);
    for (let i = 0; i < 4000; i++) { x.fillStyle = `hsl(${i % 360} 40% 50%)`; x.fillRect((i * 97) % 3000, (i * 61) % 2400, 9, 5); }
    return c.toDataURL('image/jpeg', 0.95).split(',')[1]!;
  }, (await readFile(face)).toString('base64'));
  const file = { name: 'big.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(big, 'base64') };
  await job(page, site, 'Make a photo file smaller', file);
  const same = (await download(page)).bytes;
  expect(readJpeg(same)).toMatchObject({ width: 3000, height: 2400, extras: [] }); expect(same.length).toBeLessThan(file.buffer.length);
  await page.getByRole('radio', { name: 'Under a KB limit' }).click();
  await page.getByLabel('Limit in KB').fill('400');
  await expect(page.getByText('→')).toBeVisible({ timeout: 40_000 });
  const limited = (await download(page)).bytes;
  expect(readJpeg(limited)).toMatchObject({ width: 3000, height: 2400 });
  expect(limited.length).toBeLessThanOrEqual(400_000); expect(limited.length).toBeGreaterThan(300_000);
  await page.getByLabel('Limit in KB').fill('40');
  await page.getByRole('button', { name: /Shrink to/ }).click({ timeout: 40_000 });
  await expect(page.getByRole('button', { name: /Shrink to/ })).toBeHidden({ timeout: 40_000 });
  const small = (await download(page)).bytes;
  expect(small.length).toBeLessThanOrEqual(40_000); expect(readJpeg(small).width).toBeLessThan(3000);
});

test('exports WebP and PDF', async ({ page, site }) => {
  await open(page, site, 'Kuwait Civil ID', face);
  await expect(headLine(page)).toContainText('Fits', { timeout: 20_000 });
  await tab(page, 'Save');
  await page.getByRole('radio', { name: 'PDF' }).click();
  const pdf = await save(page), text = Buffer.from(pdf.bytes).toString('latin1');
  expect(pdf.name).toBe('idsnip-kw-civil-id-500x750.pdf');
  const [, w, h] = /MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(text)!; // 40 × 60 mm in points
  expect(Number(w)).toBeCloseTo((40 / 25.4) * 72, 1); expect(Number(h)).toBeCloseTo((60 / 25.4) * 72, 1);
  await page.getByRole('radio', { name: 'WebP' }).click();
  await page.getByRole('button', { name: 'Use anyway' }).click();
  await expect(page.getByText('Official sites often refuse WebP')).toBeVisible();
  const webp = await save(page);
  expect(webp.name).toMatch(/\.webp$/); expect(readWebp(webp.bytes)).toMatchObject({ width: 500, height: 750 });
});

test('print sheet: right paper size and number of photos', async ({ page, site }) => {
  await open(page, site, 'India passport upload', face);
  await expect(headLine(page)).toContainText('Fits', { timeout: 20_000 });
  await tab(page, 'Save');
  await page.getByRole('button', { name: 'Print several on one sheet' }).click();
  await page.locator('select').first().selectOption('a4');
  await expect(page.getByRole('img', { name: '30 photos on A4' })).toBeVisible();
  const text = Buffer.from((await download(page)).bytes).toString('latin1');
  expect(text.match(/\/I Do Q/g)).toHaveLength(30); expect(text).toContain('MediaBox [0 0 595.2756 841.8898]');
  await page.locator('select').first().selectOption('photo');
  await page.getByRole('button', { name: 'One fewer' }).click();
  await page.getByRole('radio', { name: 'JPG, for a photo shop' }).click();
  await expect(page.getByRole('img', { name: '7 photos on 4 × 6 in photo paper' })).toBeVisible();
  const jpg = await download(page);
  expect(jpg.name).toBe('idsnip-sheet-in-passport-upload-4x6.jpg'); expect(readJpeg(jpg.bytes)).toEqual({ width: 1800, height: 1200, dpi: 300, extras: [] });
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Save the photo' })).toBeVisible();
});

test('signature: white JPG under 100 KB, or see-through PNG', async ({ page, site }) => {
  await job(page, site, 'Clean up a signature', fixture('scribble.jpg'));
  await page.getByRole('button', { name: 'Bottom right corner' }).press('ArrowRight');
  await tab(page, 'Clean up');
  await page.getByLabel('Ink darkness').fill('80');
  await tab(page, 'Save');
  const jpg = (await download(page)).bytes, info = readJpeg(jpg);
  expect(jpg.length).toBeLessThanOrEqual(100_000); expect(info.width).toBeGreaterThan(info.height * 1.5); expect(info.extras).toEqual([]);
  expect((await pixels(page, jpg)).corner).toEqual([255, 255, 255, 255]);
  await page.getByRole('radio', { name: 'Something else' }).click();
  await page.locator('select').first().selectOption('clear-png');
  await page.getByLabel('Width').fill('50'); await page.getByLabel('Unit').selectOption('mm');
  await expect(page.getByText('591 ×')).toBeVisible();
  const png = (await download(page)).bytes;
  expect(readPng(png)).toMatchObject({ width: 591, dpi: 300 }); expect((await pixels(page, png)).corner[3]).toBe(0);
});

test('checks say what to look at', async ({ page, site }) => {
  await open(page, site, 'Kuwait passport', face);
  await expect(headLine(page)).toContainText('Fits', { timeout: 20_000 });
  await tab(page, 'Check');
  await expect(page.getByText('That looks like a smile')).toBeVisible();
  await expect(page.getByText('JPG, 480 × 600 px')).toBeVisible();
  await tab(page, 'Size');
  await page.getByRole('button', { name: 'Flip' }).click();
  await tab(page, 'Check');
  await expect(page.getByText('The photo is flipped')).toBeVisible();
  expect((await save(page)).bytes.length).toBeGreaterThan(10_000);
});

const background = async (page: Page, name: string | RegExp) => {
  await tab(page, 'Background');
  const swatch = page.getByRole('button', { name: typeof name === 'string' ? new RegExp(`^${name}`) : name });
  await swatch.click({ timeout: 60_000 }); // waits for a cutout that started by itself
  await expect(swatch).toHaveAttribute('aria-pressed', 'true', { timeout: 60_000 });
};
const at = (page: Page, bytes: Uint8Array, points: [number, number][]) => page.evaluate(async ([b64, points]) => {
  const b = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob()), c = document.createElement('canvas');
  c.width = b.width; c.height = b.height;
  const x = c.getContext('2d')!; x.drawImage(b, 0, 0);
  return points.map(([u, v]) => [...x.getImageData(Math.floor(u * (b.width - 1)), Math.floor(v * (b.height - 1)), 1, 1).data]);
}, [Buffer.from(bytes).toString('base64'), points] as const);
const CORNERS: [number, number][] = [[0, 0], [1, 0], [0.02, 0.2], [0.98, 0.2]];

test('new background: exactly the colour asked for, and the warning goes away', async ({ page, site }) => {
  await open(page, site, 'Kuwait passport', face);
  await expect(headLine(page)).toContainText('Fits', { timeout: 20_000 });
  await expect(page.getByText('Doesn’t match the Kuwait passport rules:')).toBeVisible({ timeout: 20_000 });
  await background(page, 'Blue');
  await expect(page.getByText('Some passport offices don’t accept edited photos.')).toBeVisible();
  await expect(page.getByText('Doesn’t match the Kuwait passport rules:')).toBeHidden({ timeout: 20_000 });
  await tab(page, 'Save');
  await page.getByRole('radio', { name: 'PNG' }).click();
  if (await page.getByRole('button', { name: 'Use anyway' }).isVisible()) await page.getByRole('button', { name: 'Use anyway' }).click();
  await expect(page.getByAltText('The finished photo')).toBeVisible();
  const png = (await save(page)).bytes;
  readPng(png);
  expect(await at(page, png, CORNERS)).toEqual(CORNERS.map(() => [74, 144, 217, 255]));
  await tab(page, 'Size');
  await expect(page.getByText('on the hair we found')).toBeVisible();
  await tab(page, 'Background');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('button', { name: 'Original' })).toHaveAttribute('aria-pressed', 'true');
});

test('see-through background: PNG keeps it, JPG fills it in', async ({ page, site }) => {
  await open(page, site, 'Kuwait passport', face);
  await expect(headLine(page)).toContainText('Fits', { timeout: 20_000 });
  await background(page, 'See-through');
  await tab(page, 'Save');
  await expect(page.getByText('JPG can’t be see-through, so the background will be')).toBeVisible();
  const jpg = (await save(page)).bytes; readJpeg(jpg);
  for (const [r, g, b] of await at(page, jpg, CORNERS)) { expect(Math.abs(r! - 74)).toBeLessThan(6); expect(Math.abs(g! - 144)).toBeLessThan(6); expect(Math.abs(b! - 217)).toBeLessThan(6); }
  await page.getByRole('button', { name: 'Use PNG' }).click();
  await expect(page.getByRole('img', { name: 'The finished photo' })).toBeVisible();
  const { name, bytes } = await save(page); expect(name).toMatch(/png$/);
  expect((await at(page, bytes, [...CORNERS, [0.5, 0.5]])).map((p) => p[3])).toEqual([0, 0, 0, 0, 255]);
});

test('touching up by hand, and undoing it', async ({ page, site }) => {
  await open(page, site, 'Kuwait passport', face);
  await expect(headLine(page)).toContainText('Fits', { timeout: 20_000 });
  await background(page, 'Blue');
  const middle = async () => { const c = (await page.getByRole('application').boundingBox())!, p = await page.getByRole('application').evaluate((el) => { const e = el as HTMLCanvasElement; return [...e.getContext('2d')!.getImageData(e.width / 2, e.height / 2, 1, 1).data]; }); return { c, p }; };
  await page.getByRole('button', { name: 'Touch up by hand' }).click();
  await page.getByLabel('Brush size').fill('60');
  const { c, p: before } = await middle(), x = c.x + c.width / 2, y = c.y + c.height / 2;
  await page.mouse.move(x - 40, y); await page.mouse.down(); await page.mouse.move(x, y, { steps: 3 });
  await page.waitForTimeout(900); // a pause mustn't split the stroke into two undo steps
  await page.mouse.move(x + 40, y, { steps: 3 }); await page.mouse.up();
  await expect.poll(async () => (await middle()).p[2]! - (await middle()).p[0]!).toBeGreaterThan(20); // blue shows through the face
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(async () => (await middle()).p).toEqual(before);
  await page.getByRole('button', { name: 'Closer' }).click();
  await page.getByRole('application').press('ArrowDown');
  await page.getByRole('button', { name: 'Done' }).click();
  await tab(page, 'Size');
  await expect(headLine(page)).toContainText('75%'); // painting never moves the crop
});

test('moving past the cutout makes a new one', async ({ page, site }) => {
  await open(page, site, 'India passport upload', face);
  await expect(headLine(page)).toContainText('Fits', { timeout: 20_000 });
  await background(page, 'White');
  await tab(page, 'Size');
  for (let i = 0; i < 26; i++) await page.getByRole('button', { name: 'Zoom out' }).click();
  await expect(page.getByText('Cutting out the person')).toBeHidden({ timeout: 40_000 });
  const { bytes } = await save(page);
  expect((await at(page, bytes, CORNERS)).map((p) => Math.min(...p) > 249)).toEqual([true, true, true, true]);
});

test('rules are stated on every tab, and saving asks once more but never refuses', async ({ page, site }) => {
  await open(page, site, 'Kuwait passport', face);
  const strip = page.getByText('Doesn’t match the Kuwait passport rules:');
  await expect(strip).toBeVisible({ timeout: 25_000 });
  await tab(page, 'Light'); await expect(strip).toBeVisible();
  await tab(page, 'Background'); await expect(strip).toBeVisible();
  await tab(page, 'Check'); await expect(page.getByText('match the Kuwait passport rules.')).toBeVisible();
  await tab(page, 'Save');
  const button = page.getByRole('button', { name: 'Download', exact: true });
  await expect(button).toBeEnabled({ timeout: 40_000 });
  await button.click();
  await expect(page.getByRole('dialog')).toContainText('The office could refuse this photo.');
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  const { bytes } = await save(page);
  expect(bytes.length).toBeGreaterThan(5_000);
  await expect(page.getByText('Saved. Still doesn’t match the rules: background')).toBeVisible();
  // One tap puts it right.
  await tab(page, 'Check');
  await page.getByRole('button', { name: 'Change the background' }).click({ timeout: 40_000 });
  await expect(page.getByRole('button', { name: /^Blue/ })).toHaveAttribute('aria-pressed', 'true', { timeout: 60_000 });
  await tab(page, 'Check');
  await expect(page.getByText('match the Kuwait passport rules.')).toBeHidden({ timeout: 20_000 });
});

test('the cutout can be cancelled, and a broken download is explained', async ({ page, site, browserName }) => {
  test.skip(browserName !== 'chromium', 'needs routing inside service workers');
  let release = () => undefined as void;
  const held = new Promise<void>((ok) => { release = ok; });
  await page.context().route('**/models/modnet*', async (r) => { await held; await r.fulfill({ status: 200, body: 'broken' }); });
  await open(page, site, 'Kuwait passport', face);
  await expect(headLine(page)).toContainText('Fits', { timeout: 20_000 });
  await tab(page, 'Background');
  const blue = page.getByRole('button', { name: /^Blue/ }), cancel = page.getByRole('button', { name: 'Cancel' });
  if (await cancel.isVisible()) await cancel.click(); // on desktop it starts by itself
  await blue.click();
  await expect(page.getByText('Getting the background remover')).toBeVisible();
  await cancel.click();
  await expect(blue).toBeEnabled(); await expect(blue).toHaveAttribute('aria-pressed', 'false');
  release();
  await blue.click();
  await expect(page.getByText('The background couldn’t be removed')).toBeVisible({ timeout: 40_000 });
  await page.context().unroute('**/models/modnet*');
  await blue.click();
  await expect(blue).toHaveAttribute('aria-pressed', 'true', { timeout: 60_000 });
});

test('the cutout works on a photo stored sideways', async ({ page, site }) => {
  await open(page, site, 'Kuwait passport', fixture('sideways-gps.jpg'));
  await expect(headLine(page)).toContainText('Fits', { timeout: 20_000 });
  await background(page, 'Blue');
  const seen = await at(page, (await save(page)).bytes, [...CORNERS, [0.5, 0.5]]), blueish = (p: number[]) => p[2]! - p[0]! > 100;
  expect(seen.map(blueish)).toEqual([true, true, true, true, false]);
});

const custom = async (page: Page, site: Site, file: string) => {
  await page.goto(site.url);
  await page.getByRole('button', { name: /Another size/ }).click();
  await page.getByLabel('Width').fill('600'); await page.getByLabel('Height').fill('750'); await page.getByLabel('Unit').selectOption('px');
  await page.getByRole('button', { name: 'Use this size' }).click();
  await add(page, file);
  await expect(headLine(page)).toBeVisible({ timeout: 30_000 });
};
const coat = async (page: Page, name: RegExp) => {
  const b = page.getByRole('button', { name });
  await b.click({ timeout: 60_000 }); // waits for a cutout that started by itself
  await expect(b).toHaveAttribute('aria-pressed', 'true', { timeout: 60_000 });
};
/** Low down on both sides: her orange suit, or a black coat. */
const CHEST: [number, number][] = [[0.12, 0.985], [0.88, 0.985]];
const dark = (p: number[]) => Math.max(...p.slice(0, 3)) < 90;

test('a coat replaces the clothes, can be moved, and undone', async ({ page, site }) => {
  await custom(page, site, face);
  await tab(page, 'Coat');
  await expect(page.getByText('This changes how you look in the photo.')).toBeHidden(); // it's fine for a size of your own
  await coat(page, /Suit and tie.*Black/);
  const first = await at(page, (await save(page)).bytes, [...CHEST, [0.5, 0.45], ...CORNERS]);
  expect(first.map(dark)).toEqual([true, true, false, false, false, false, false]);
  expect(Math.min(...first[3]!)).toBeGreaterThan(249); // the background came along by itself
  await tab(page, 'Coat');
  await coat(page, /Blazer.*Navy/);
  const size = page.getByLabel('Coat size'), stage = page.getByRole('application', { name: /Drag to move the coat/ });
  await size.fill('120'); await page.getByLabel('Tilt').fill('4');
  await stage.press('ArrowDown'); await page.getByRole('button', { name: 'Move coat left' }).click();
  await expect(size).toHaveValue('120'); await expect(page.getByLabel('Tilt')).toHaveValue('4');
  const box = (await stage.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.mouse.move(box.x + box.width / 2, box.y + 5, { steps: 4 }); await page.mouse.up();
  const moved = await at(page, (await save(page)).bytes, [[0.12, 0.8], [0.88, 0.8]]);
  for (const [r, , b] of moved) expect(b! - r!).toBeGreaterThan(15); // navy where the wall was
  await tab(page, 'Coat');
  await page.getByRole('button', { name: 'Auto fit the coat' }).click();
  await expect(size).toHaveValue('100');
  await page.getByRole('button', { name: 'None' }).click();
  await expect(size).toBeHidden();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(size).toHaveValue('100');
});

test('coats are hidden for official photos, with the warning in full', async ({ page, site }) => {
  await open(page, site, 'Kuwait passport', face);
  await expect(headLine(page)).toContainText('Fits', { timeout: 20_000 });
  await tab(page, 'Coat');
  const warning = page.getByText('This changes how you look in the photo. Don’t use it for passports, visas or government IDs. It’s fine for CVs, profile pictures, and college or office IDs that allow it.');
  await expect(warning).toBeVisible();
  await expect(page.getByRole('button', { name: /Suit and tie/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Show anyway' }).click();
  await expect(warning).toBeVisible();
  await coat(page, /Suit and tie.*Navy/);
  await tab(page, 'Check'); await expect(warning).toBeVisible();
  await expect(page.getByText('You put a coat on, which changes how you look.')).toBeVisible({ timeout: 20_000 });
  expect((await save(page)).bytes.length).toBeGreaterThan(10_000); // still never blocked
  await expect(warning).toBeVisible();
});

test('taking the background away takes the coat off, and a coat never follows into a passport photo', async ({ page, site }) => {
  await custom(page, site, face);
  await tab(page, 'Coat'); await coat(page, /Blazer.*Black/);
  await tab(page, 'Background'); await page.getByRole('button', { name: 'Original' }).click();
  await tab(page, 'Coat');
  await expect(page.getByRole('button', { name: 'None' })).toHaveAttribute('aria-pressed', 'true');
  await coat(page, /Blazer.*Black/);
  const india = page.getByRole('button', { name: 'India passport upload' });
  await expect(async () => { if (!(await india.isVisible())) await page.getByRole('button', { name: 'Back', exact: true }).click({ timeout: 1000 }); await expect(india).toBeVisible({ timeout: 500 }); }).toPass({ timeout: 15_000 });
  await india.click();
  await tab(page, 'Coat');
  await expect(page.getByRole('button', { name: 'Show anyway' })).toBeVisible();
});

test('the coat fits a photo stored sideways', async ({ page, site }) => {
  await custom(page, site, fixture('sideways-gps.jpg'));
  await tab(page, 'Coat'); await coat(page, /Suit and tie.*Black/);
  expect((await at(page, (await save(page)).bytes, CHEST)).map(dark)).toEqual([true, true]);
});

test('no accessibility problems on any screen', async ({ page, site }) => {
  const scan = async (where: string) => {
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(violations.map((v) => `${where}: ${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  };
  await page.goto(site.url); await scan('home');
  await page.getByRole('button', { name: 'Settings' }).click(); await scan('settings');
  await page.goto(site.url); await page.getByRole('button', { name: /Another size/ }).click(); await scan('own size');
  await page.goto(site.url); await page.getByRole('button', { name: 'Kuwait passport' }).click(); await scan('add');
  await add(page, face);
  await expect(headLine(page)).toContainText('Fits', { timeout: 20_000 }); await scan('Size');
  await background(page, 'Blue'); await scan('Background');
  await page.getByRole('button', { name: 'Touch up by hand' }).click(); await scan('touch up'); await page.getByRole('button', { name: 'Done' }).click();
  await tab(page, 'Light'); await scan('Light');
  await tab(page, 'Coat'); await scan('coat warning');
  await page.getByRole('button', { name: 'Show anyway' }).click(); await coat(page, /Blazer.*Navy/); await scan('Coat');
  await tab(page, 'Check'); await expect(page.getByText('You put a coat on')).toBeVisible({ timeout: 20_000 }); await scan('Check');
  await tab(page, 'Save'); await expect(page.getByAltText('The finished photo')).toBeVisible({ timeout: 20_000 }); await scan('Save');
  await page.getByRole('button', { name: 'Print several on one sheet' }).click(); await expect(page.getByRole('img', { name: /photos on/ })).toBeVisible(); await scan('print');
  await page.goto(site.url); await page.getByRole('button', { name: 'Make a photo file smaller' }).click(); await add(page, face); await expect(page.getByText('→')).toBeVisible({ timeout: 20_000 }); await scan('compress');
  await page.goto(site.url); await page.getByRole('button', { name: 'Clean up a signature' }).click(); await add(page, fixture('scribble.jpg')); await expect(page.getByRole('navigation')).toBeVisible(); await scan('signature');
  await tab(page, 'Clean up'); await scan('clean up'); await tab(page, 'Save'); await scan('save signature');
});

test('on a short screen, or at 200% zoom, the tabs and the photo stay in view', async ({ page, site }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await open(page, site, 'Kuwait passport', face);
  for (const name of ['Size', 'Light', 'Background', 'Coat', 'Check', 'Save']) await expect(page.getByRole('navigation').getByRole('button', { name })).toBeInViewport({ ratio: 0.99 });
  await expect(page.getByRole('application')).toBeInViewport({ ratio: 0.99 }); // WebKit rounds half a pixel away
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight)).toBe(true);
});

test('a new screen moves the focus to its title', async ({ page, site }) => {
  await page.goto(site.url);
  await page.getByRole('button', { name: 'Kuwait passport' }).press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(page).toHaveTitle(/^.+ · IDSnip$/);
});

async function setUpOffline(page: Page, site: Site) {
  // Firefox waits for an answer to its storage prompt. The download mustn't.
  await page.addInitScript(() => { navigator.storage.persist = () => new Promise(() => undefined); });
  await page.goto(site.url); await workerReady(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Set up offline use' }).click();
  await expect(page.getByText('Everything’s saved on this device')).toBeVisible({ timeout: 60_000 });
}
test('everything works with the server gone, once set up', async ({ page, site, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright WebKit has no service worker storage to rely on');
  await setUpOffline(page, site);
  await site.stop();
  await open(page, site, 'India passport upload', fixture('astronaut.heic'));
  await expect(headLine(page)).toContainText('Fits', { timeout: 25_000 });
  await background(page, 'White');
  expect(readJpeg((await save(page)).bytes)).toMatchObject({ width: 630, height: 810, dpi: 457 });
  await tab(page, 'Coat'); await page.getByRole('button', { name: 'Show anyway' }).click(); await coat(page, /Suit and tie.*Charcoal/);
  await job(page, site, 'Make a photo file smaller', face); // PNG in, WebP out
  expect(readWebp((await download(page)).bytes)).toMatchObject({ width: 512, height: 512 });
  await page.getByRole('radio', { name: 'Don’t touch the picture' }).click();
  await expect(page.getByText('→')).toBeVisible({ timeout: 20_000 });
  expect(readPng((await download(page)).bytes)).toMatchObject({ width: 512, height: 512 });
  await job(page, site, 'Clean up a signature', fixture('scribble.jpg'));
  await tab(page, 'Save');
  expect(readJpeg((await download(page)).bytes).dpi).toBe(300);
  await page.goto(site.url);
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByText('Everything’s saved on this device')).toBeVisible();
  await page.getByRole('button', { name: 'Clear saved data' }).click();
  await expect(page.getByText('Not fully saved yet.')).toBeVisible();
});
