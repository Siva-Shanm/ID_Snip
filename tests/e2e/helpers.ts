import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test as base, expect, type Locator, type Page } from '@playwright/test';
// @ts-expect-error plain JS
import { start } from '../../scripts/serve.mjs';

export interface Site { url: string; posts: string[]; stop(): Promise<void> }
export const fixture = (name: string) => join(import.meta.dirname, '../fixtures', name);

/** Every test fails if anything at all is requested from another address, blocked or not. */
export const test = base.extend<{ site: Site }>({
  site: async ({ context }, use) => {
    const site = (await start()) as Site;
    const outside: string[] = [], errors: string[] = [];
    context.on('request', (r) => { if (/^(https?|wss?):/.test(r.url()) && new URL(r.url()).origin !== site.url) outside.push(r.url()); });
    context.on('console', (m) => { if (/Content Security Policy|Content-Security-Policy/i.test(m.text())) outside.push(m.text()); });
    context.on('console', (m) => { if (/^(Face finder failed|Could not)/.test(m.text())) console.log(m.text().slice(0, 600)); });
    context.on('weberror', (e) => errors.push(e.error().message));
    await use(site);
    await site.stop();
    expect(outside).toEqual([]);
    expect(errors).toEqual([]);
  },
});
export { expect };

type FileArg = string | { name: string; mimeType: string; buffer: Buffer };
export async function add(page: Page, file: FileArg) { await page.locator('input[type=file]').last().setInputFiles(file); }
export async function open(page: Page, site: Site, preset: string, file: FileArg) {
  await page.goto(site.url);
  await page.getByRole('button', { name: preset }).click();
  await add(page, file);
  await expect(page.getByRole('navigation')).toBeVisible();
}
/** A photo that breaks a rule asks once more before it saves. */
export async function press(page: Page, button: Locator) {
  await button.click();
  const anyway = page.getByRole('dialog').getByRole('button', { name: 'Download anyway' });
  if (await anyway.isVisible()) await anyway.click();
}
export const headLine = (page: Page) => page.getByText(/Head is \d+%/);
export const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name }).click();
/** Exports and reads back the file that was really saved. */
export async function save(page: Page, button: string | RegExp = 'Download') {
  await tab(page, 'Save');
  const b = page.getByRole('button', { name: button, exact: typeof button === 'string' });
  await expect(b).toBeEnabled({ timeout: 20_000 });
  const [d] = await Promise.all([page.waitForEvent('download'), press(page, b)]);
  return { name: d.suggestedFilename(), bytes: new Uint8Array(await readFile(await d.path())) };
}
export const workerReady = (page: Page) => page.waitForFunction(() => navigator.serviceWorker.controller !== null);
/** Average colour of the middle of a saved image, decoded by the browser. */
export const middleColour = (page: Page, bytes: Uint8Array) => page.evaluate(async (b64) => {
  const img = new Image();
  img.src = `data:image/png;base64,${b64}`;
  await img.decode();
  const c = document.createElement('canvas'); c.width = c.height = 1;
  const x = c.getContext('2d')!;
  x.drawImage(img, img.width / 2 - 5, img.height / 2 - 5, 10, 10, 0, 0, 1, 1);
  return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3);
}, Buffer.from(bytes).toString('base64'));
