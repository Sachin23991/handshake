import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { openChromium } from './chromium.mjs';

const input = new URL('../index.html', import.meta.url);
const output = new URL('../dist/', import.meta.url);
const source = await readFile(input, 'utf8');
const browser = await openChromium();
let cover;
let description;

try {
  await browser.viewport(1280, 900, 2);
  await browser.navigate(input.href);
  const clip = await browser.evaluate(`(async () => {
    document.documentElement.dataset.capture = '';
    await document.fonts.ready;
    const board = document.querySelector('#comparison-board');
    const { x, y, width, height } = board.getBoundingClientRect();
    if (board.scrollWidth > width || board.scrollHeight > height) throw new Error('The cover layout overflows.');
    return { x: x + scrollX, y: y + scrollY, width, height, scale: 1 };
  })()`);
  const screenshot = await browser.send('Page.captureScreenshot', { format: 'png', clip, captureBeyondViewport: true });
  cover = Buffer.from(screenshot.data, 'base64');
  description = await browser.evaluate(`document.querySelector('[data-description]').textContent.trim()`);
} finally {
  await browser.close();
}

const length = Array.from(description).length;
if (length > 500) throw new Error(`Profile description exceeds 500 characters (${length}).`);
if (cover.readUInt32BE(16) !== 2240 || cover.readUInt32BE(20) !== 1260) throw new Error('Expected a 2240 × 1260 cover.');

const html = source.replaceAll('./dist/response-lab-cover.png', `data:image/png;base64,${cover.toString('base64')}`);
await mkdir(output, { recursive: true });
await Promise.all([
  writeFile(new URL('index.html', output), html),
  writeFile(new URL('response-lab-cover.png', output), cover),
  writeFile(new URL('profile-description.txt', output), `${description}\n`),
]);
console.log(`Built dist/index.html, a 2240 × 1260 cover PNG, and a ${length}-character profile description.`);
