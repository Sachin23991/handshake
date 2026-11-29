import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { openChromium } from '../scripts/chromium.mjs';

const site = new URL('../dist/index.html', import.meta.url);

test('the profile description and evidence cover match the offline site', async () => {
  const description = (await readFile(new URL('profile-description.txt', site), 'utf8')).trim();
  const cover = await readFile(new URL('response-lab-cover.png', site));
  const html = await readFile(site, 'utf8');
  assert.match(html, /Rewrite “I need your answer today” to sound more polite without changing its meaning\./);
  assert.match(html, /not historical OpenAI outputs/);
  assert.match(description, /^I preferred Response A\..*today.*when you get a chance.*I learned/);
  assert.ok(Array.from(description).length <= 500);
  assert.ok(html.includes(description));
  assert.equal(cover.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(cover.readUInt32BE(16), 2240);
  assert.equal(cover.readUInt32BE(20), 1260);
  assert.ok(html.includes(`href="data:image/png;base64,${cover.toString('base64')}" download="response-lab-cover.png"`));
});

test('desktop and mobile rendering, evidence, interactive lab, preview, and copying', async (t) => {
  const browser = await openChromium();
  t.after(() => browser.close());
  const errors = [];
  browser.events.on('Runtime.exceptionThrown', ({ exceptionDetails }) => errors.push(exceptionDetails.text));
  await browser.viewport(1440, 900);
  await browser.navigate(site.href);

  assert.equal(await browser.evaluate('document.location.protocol'), 'file:');
  assert.equal(await browser.evaluate('document.querySelectorAll(".response").length'), 2);
  assert.equal(await browser.evaluate('document.querySelectorAll(".anatomy-card").length'), 3);
  assert.equal(await browser.evaluate('document.querySelectorAll(".stage-card").length'), 3);
  assert.equal(await browser.evaluate('getComputedStyle(document.querySelector(".response-pair")).gridTemplateColumns.split(" ").length'), 2);
  assert.deepEqual(await browser.evaluate(`Array.from(document.querySelectorAll('tbody tr'), row => Array.from(row.cells).slice(1).map(cell => cell.textContent.trim()))`), [['Pass', 'Pass'], ['Pass', 'Miss']]);

  /* Evidence highlight toggle */
  await browser.evaluate(`document.querySelector('[data-toggle-evidence]').click()`);
  assert.deepEqual(await browser.evaluate(`[
    document.querySelector('[data-toggle-evidence]').getAttribute('aria-pressed'),
    document.querySelector('#comparison-board').dataset.evidence,
    getComputedStyle(document.querySelector('.response mark')).backgroundImage,
  ]`), ['false', 'off', 'none']);
  await browser.evaluate(`document.querySelector('[data-toggle-evidence]').click()`);
  assert.equal(await browser.evaluate(`document.querySelector('#comparison-board').dataset.evidence`), 'on');

  /* Interactive Hill-Climbing vs Reward-Hacking lens */
  assert.equal(await browser.evaluate(`document.querySelector('#reward-lab').dataset.evalLens`), 'balanced');
  await browser.evaluate(`document.querySelector('[data-eval-mode="proxy"]').click()`);
  assert.deepEqual(await browser.evaluate(`[
    document.querySelector('#reward-lab').dataset.evalLens,
    document.querySelector('[data-eval-mode="proxy"]').getAttribute('aria-pressed'),
    document.querySelector('[data-eval-mode="balanced"]').getAttribute('aria-pressed'),
    document.querySelector('#tag-b').textContent,
    document.querySelector('#hill-active-dot').getAttribute('transform'),
  ]`), ['proxy', 'true', 'false', 'Higher proxy · 96%', 'translate(387, 93)']);
  await browser.evaluate(`document.querySelector('[data-eval-mode="balanced"]').click()`);
  assert.equal(await browser.evaluate(`document.querySelector('#tag-a').textContent`), 'Rewarded · 100%');

  /* Cover preview modal */
  assert.equal(await browser.evaluate(`(async () => {
    document.querySelector('[data-open-cover]').click();
    const dialog = document.querySelector('#cover-preview');
    const image = dialog.querySelector('img');
    await image.decode();
    return dialog.matches(':modal') && image.naturalWidth === 2240;
  })()`), true);
  await browser.evaluate(`document.querySelector('#cover-preview button').click()`);
  assert.equal(await browser.evaluate(`document.querySelector('#cover-preview').open`), false);

  /* Copy description & rationale (clipboard + fallback selection) */
  const description = (await readFile(new URL('profile-description.txt', site), 'utf8')).trim();
  assert.equal(await browser.evaluate(`(async () => {
    let copied;
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text) => { copied = text; } },
    });
    document.querySelector('[data-copy-description]').click();
    await Promise.resolve();
    return copied;
  })()`), description);
  assert.equal(await browser.evaluate(`document.querySelector('[data-copy-status]').textContent`), 'Description copied.');
  assert.equal(await browser.evaluate(`document.querySelector('[data-description-count]').textContent`), `${Array.from(description).length} / 500 characters`);

  await browser.evaluate(`document.querySelector('.rationale-details').open = true; document.querySelector('[data-copy-rationale]').click();`);
  assert.equal(await browser.evaluate(`document.querySelector('[data-copy-status]').textContent`), 'Full rationale copied.');

  assert.equal(await browser.evaluate(`(async () => {
    navigator.clipboard.writeText = async () => { throw new Error('Clipboard blocked'); };
    document.querySelector('[data-copy-description]').click();
    await Promise.resolve();
    return getSelection().toString();
  })()`), description);

  /* Responsive layout & zero horizontal overflow across desktop, tablet, and mobile */
  for (const width of [1440, 1024, 768, 540, 390, 320]) {
    await browser.viewport(width, 844);
    const dims = await browser.evaluate('({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth })');
    assert.equal(dims.scrollWidth, dims.clientWidth, `No horizontal overflow at ${width}px`);
    assert.ok(dims.clientWidth >= width - 20, `Viewport width respected at ${width}px`);
  }
  assert.equal(await browser.evaluate('getComputedStyle(document.querySelector(".response-pair")).gridTemplateColumns.split(" ").length'), 1);
  assert.equal(await browser.evaluate('getComputedStyle(document.querySelector(".pipeline")).gridTemplateColumns.split(" ").length'), 1);
  assert.deepEqual(errors, []);
});
