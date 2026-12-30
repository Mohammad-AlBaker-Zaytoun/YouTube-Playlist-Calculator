/**
 * Uses the real page in a real browser, with invented answers in place of YouTube.
 * Start `npm run preview:fake` after a build, then run `npm run check:page`.
 * PAGE_URL and PAGE_BROWSER (a Playwright channel, "msedge" by default) can be set.
 */
import assert from 'node:assert/strict';
import { chromium, type BrowserContextOptions, type Page } from 'playwright-core';
import { clock, longDate, today } from '../../src/core/index.ts';
import { SAMPLES } from '../../src/samples.ts';

const URL_BASE = process.env.PAGE_URL ?? 'http://127.0.0.1:4393/';
const browser = await chromium.launch({ channel: process.env.PAGE_BROWSER ?? 'msedge' });
const problems: string[] = [];
const outside: string[] = [];

async function open(hash = '', options: BrowserContextOptions = {}): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    permissions: ['clipboard-read', 'clipboard-write'],
    ...options,
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    // The browser itself logs every refused answer, and this script asks for them.
    const expected = message.text().startsWith('Failed to load resource');
    if (['error', 'warning'].includes(message.type()) && !expected) problems.push(message.text());
  });
  page.on('request', (request) => {
    if (!request.url().startsWith(URL_BASE)) outside.push(request.url());
  });
  await page.goto(URL_BASE + hash);
  return page;
}

const calm: BrowserContextOptions = { reducedMotion: 'reduce' };
const text = async (page: Page, id: string): Promise<string> =>
  (await page.locator(`#${id}`).innerText()).replaceAll('\u00a0', ' ');

/** The digits a visitor sees through the windows of the counter. */
const digits = (page: Page): Promise<string> =>
  page.locator('.drum').evaluateAll((drums) =>
    drums
      .map((drum) => {
        const top = drum.getBoundingClientRect().top;
        const cell = [...drum.querySelectorAll('span')].find(
          (span) => Math.abs(span.getBoundingClientRect().top - top) < 1.5,
        );
        return cell?.textContent ?? '?';
      })
      .join(''),
  );
const asDigits = (seconds: number): string => clock(Math.round(seconds)).replaceAll(':', '').padStart(6, '0');

async function counterShows(page: Page, seconds: number, what: string): Promise<void> {
  const wanted = asDigits(seconds);
  let seen = '';
  for (let tries = 0; tries < 80; tries++) {
    seen = await digits(page);
    if (seen === wanted) return;
    await page.waitForTimeout(100);
  }
  assert.equal(seen, wanted, what);
}
/** The deck draws on the next frame, so its words can come a moment after the key. */
async function becomes(page: Page, id: string, wanted: RegExp): Promise<void> {
  for (let tries = 0; tries < 30 && !wanted.test(await text(page, id)); tries++) await page.waitForTimeout(50);
  assert.match(await text(page, id), wanted);
}
const length = (videos: readonly { sec: number | null }[]): number =>
  videos.reduce((sum, video) => sum + (video.sec ?? 0), 0);

async function step(name: string, run: () => Promise<void>): Promise<void> {
  const began = Date.now();
  await run();
  console.log(`ok  ${name} (${((Date.now() - began) / 1000).toFixed(1)} s)`);
}

const BOAT = length(SAMPLES.boat.videos);
const ODDS = length(SAMPLES.odds.videos);

try {
  await step('the first tape winds itself and counts to the true total', async () => {
    const page = await open();
    await page.waitForFunction(() => document.getElementById('runText')?.textContent === 'Stop', null, { timeout: 9000 });
    await counterShows(page, BOAT, 'total');
    assert.equal(await text(page, 'printed'), 'Sample tape');
    assert.ok(await page.locator('#youtube').isHidden(), 'no YouTube logo beside a sample');
    await page.locator('.key', { hasText: '1.5x' }).click();
    await counterShows(page, BOAT / 1.5, 'total at 1.5x');
    await page.context().close();
  });

  await step('changes during the loading show give the true result at once', async () => {
    const page = await open();
    await page.waitForTimeout(700);
    await page.locator('[data-tape=odds]').click();
    await page.waitForTimeout(120);
    await page.locator('.key', { hasText: '2x' }).click();
    await counterShows(page, ODDS / 2, 'odds at 2x');
    assert.equal(await text(page, 'written'), SAMPLES.odds.name);
    assert.match(await text(page, 'under'), /2 not counted: 1 deleted, 1 private\./);
    await page.context().close();
  });

  await step('touching the old tape while it leaves does not lose the new one', async () => {
    const page = await open();
    await page.locator('#run', { hasText: 'Stop' }).waitFor({ timeout: 9000 });
    await page.fill('#link', 'PLfake-normal-0001');
    const strip = await page.locator('#tapeArea').boundingBox();
    assert.ok(strip);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(60);
    await page.mouse.click(700, strip.y + 20);
    await page.getByText('From YouTube', { exact: true }).waitFor({ timeout: 5000 });
    await page.context().close();
  });

  await step('the knob works by keyboard, by dragging and by its buttons', async () => {
    const page = await open('', calm);
    const slider = page.getByRole('slider', { name: 'Watching time per day' });
    await slider.focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await text(page, 'hoursOut'), '1 h 15 m');
    await page.keyboard.press('PageUp');
    assert.equal(await text(page, 'hoursOut'), '2 h 15 m');
    await page.keyboard.press('End');
    assert.equal(await text(page, 'hoursOut'), '12 h');
    assert.ok(await page.locator('#more').isDisabled());
    const spoken = (await slider.getAttribute('aria-valuetext')) ?? '';
    assert.ok(spoken.includes((await text(page, 'finDate')).replaceAll('\n', ' ')), spoken);
    await page.keyboard.press('Home');
    assert.equal(await text(page, 'hoursOut'), '15 m');
    const box = await page.locator('#knob').boundingBox();
    assert.ok(box);
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x - 40, y + 30);
    await page.mouse.down();
    await page.mouse.move(x - 45, y, { steps: 6 });
    await page.mouse.move(x, y - 45, { steps: 8 });
    await page.mouse.up();
    assert.match(await text(page, 'hoursOut'), /^[4-6] h/);
    await page.context().close();
  });

  await step('the range follows boxes, handles and keys, and explains mistakes', async () => {
    const page = await open('', calm);
    await page.fill('#from', '5');
    await page.fill('#to', '12');
    await page.keyboard.press('Enter');
    await counterShows(page, length(SAMPLES.boat.videos.slice(4, 12)), 'videos 5 to 12');
    await page.fill('#to', '99');
    await page.keyboard.press('Enter');
    assert.match(await text(page, 'rangeNote'), /at most 41/);
    assert.equal(await page.getAttribute('#to', 'aria-invalid'), 'true');
    await page.locator('#whole').click();
    assert.equal(await page.inputValue('#from'), '');
    await page.getByRole('slider', { name: 'Last video' }).focus();
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.inputValue('#to'), '40');
    const handle = await page.locator('#hFrom').boundingBox();
    assert.ok(handle);
    await page.mouse.move(handle.x + handle.width - 8, handle.y + 20);
    await page.mouse.down();
    await page.mouse.move(600, handle.y + 20, { steps: 6 });
    await page.mouse.up();
    assert.ok(Number(await page.inputValue('#from')) > 5);
    await page.getByRole('slider', { name: 'Place on the tape' }).focus();
    await page.keyboard.press('Home');
    await becomes(page, 'nowTitle', /^1\. /);
    await page.keyboard.press('ArrowRight');
    await becomes(page, 'nowTitle', /^2\. /);
    await page.context().close();
  });

  await step('a copied link opens the same tape with the same finish date', async () => {
    const page = await open('#tape=odds&speed=1.25&from=2&hours=2&days=0111110', calm);
    await page.locator('#copyLink').click();
    await page.getByText('Link copied').waitFor();
    const address = await page.evaluate(() => navigator.clipboard.readText());
    assert.ok(address.includes(`start=${today()}`));
    const friend = await open(new URL(address).hash, calm);
    assert.equal(await text(friend, 'finDate'), await text(page, 'finDate'));
    assert.equal(await digits(friend), await digits(page));
    await page.locator('#copyPlan').click();
    await page.getByText('Plan copied').waitFor();
    assert.match(await page.evaluate(() => navigator.clipboard.readText()), /\(sample\)/);
    await page.context().close();
    await friend.context().close();
  });

  await step('a pasted link loads real answers, waits openly and can be cancelled', async () => {
    const page = await open('', calm);
    await page.fill('#link', 'https://youtu.be/dQw4w9WgXcQ');
    await page.keyboard.press('Enter');
    assert.match(await text(page, 'note'), /one video/);
    await page.evaluate(() =>
      navigator.clipboard.writeText('Look: https://youtube.com/playlist?list=PLfake-mixed-00001&si=abc_12'),
    );
    await page.fill('#link', '');
    await page.focus('#link');
    await page.keyboard.press('Control+V');
    await page.locator('#note a').waitFor();
    assert.equal(await text(page, 'printed'), 'From YouTube');
    assert.match((await page.locator('#youtube').getAttribute('href')) ?? '', /list=PLfake-mixed-00001/);
    assert.match(await text(page, 'under'), /not counted: /);
    assert.match((await page.locator('#note a').getAttribute('href')) ?? '', /list=PLfake-mixed-00001/);
    await page.fill('#link', 'PLfake-slow-000001');
    await page.keyboard.press('Enter');
    await page.getByText('Reading the playlist from YouTube', { exact: true }).waitFor();
    await page.locator('#run', { hasText: 'Cancel' }).click();
    assert.equal(await text(page, 'screenTitle'), 'Stopped');
    await page.locator('#retry').click();
    await page.locator('#note a').waitFor({ timeout: 9000 });
    await page.context().close();
  });

  await step('every refusal has its own words, and an empty deck instead of a sample', async () => {
    const page = await open('', calm);
    const seen = new Set<string>();
    const refused = async (id: string): Promise<void> => {
      await page.fill('#link', id);
      await page.keyboard.press('Enter');
      await page.waitForFunction((list) => location.hash.includes(list), id);
      await page.locator('#screen').waitFor();
      seen.add(await text(page, 'screenText'));
      assert.equal(await digits(page), '000000', id);
      assert.ok(await page.locator('#plan').isHidden(), id);
      await page.locator('#playSample').click();
      await counterShows(page, BOAT, 'the sample, asked for');
    };
    const ids = ['private-0001', 'empty-00001', 'quota-00001', 'busy-000001', 'badkey-0001', 'down-000001', 'gone-000001', 'nobody-00001'];
    for (const id of ids) await refused(`PLfake-${id}`);
    await page.route('**/api/playlist/**', (route) => route.abort());
    await refused('PLfake-normal-0001');
    await page.unroute('**/api/playlist/**');
    await page.route('**/api/playlist/**', (route) => route.fulfill({ status: 503, json: { code: 'no-key' } }));
    await refused('PLfake-normal-0002');
    assert.equal(seen.size, ids.length + 2);
    await page.context().close();
  });

  await step('long playlists group their rings and say so', async () => {
    const page = await open('#list=PLfake-five-hundred', calm);
    await page.locator('#ringNote').waitFor();
    assert.match(await text(page, 'ringNote'), /^One ring is \d+ videos$/);
    assert.match(await text(page, 'blockNote'), /^One block is \d+ videos/);
    await page.fill('#from', '123');
    await page.keyboard.press('Enter');
    assert.equal(await page.inputValue('#from'), '123');
    await page.fill('#link', 'PLfake-five-thousand');
    await page.keyboard.press('Enter');
    await page.locator('#under', { hasText: '5,000 videos' }).waitFor({ timeout: 30_000 });
    const began = Date.now();
    for (let i = 0; i < 8; i++) await page.locator('#more').click();
    const each = (Date.now() - began) / 8;
    console.log(`    5,000 videos: ${each.toFixed(0)} ms for each press of the hours key`);
    await page.locator('#all summary').click();
    await page.locator('#rows tr').first().waitFor();
    assert.equal(await page.locator('#rows tr').count(), 5000);
    await page.context().close();
  });

  await step('damaged addresses fall back to something that works', async () => {
    for (const hash of ['#tape=nothing&speed=9&hours=-4&start=2027-02-31', '#%%%', '#list=../etc', '#tape=boat&from=30&to=2']) {
      const page = await open(hash, calm);
      await counterShows(page, BOAT, hash);
      assert.equal((await text(page, 'finInfo')).includes('starting today'), true, hash);
      await page.context().close();
    }
  });

  await step('nothing is cut off at any size, and the knob and date share a screen', async () => {
    const page = await open('#tape=odds&speed=1.25', calm);
    for (const [width, height] of [[320, 568], [390, 664], [768, 1024], [844, 390], [667, 375], [1024, 768], [1440, 900], [1920, 1080]] as const) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(150);
      const found = await page.evaluate(() => {
        const box = (selector: string): DOMRect => {
          const element = document.querySelector(selector);
          if (!element) throw new Error(selector);
          return element.getBoundingClientRect();
        };
        const cut = [...document.querySelectorAll('.top *, main *, footer *')]
          .filter((element) => !element.closest('.drum, svg, .sr, .well, .table-wrap'))
          .filter((element) => {
            const { left, right, width: w } = element.getBoundingClientRect();
            return w > 0 && (right > innerWidth + 1 || left < -1);
          })
          .map((element) => element.id || element.className || element.tagName);
        const controls = ['#knob', '.step', '#finish'].map(box);
        return {
          cut,
          scroll: document.documentElement.scrollWidth - innerWidth,
          reach: Math.max(...controls.map((r) => r.bottom)) - Math.min(...controls.map((r) => r.top)),
          overlap: box('#finish').bottom - box('.strip').top,
        };
      });
      assert.deepEqual(found.cut, [], `${width} wide`);
      assert.ok(found.scroll <= 0, `${width} wide scrolls sideways`);
      assert.ok(found.reach < height, `${width}x${height}: knob, buttons and date need ${found.reach} px`);
      if (width < 844) assert.ok(found.overlap <= 0, `${width} wide: date over the strip`);
    }
    await page.context().close();
  });

  await step('touch works on a phone', async () => {
    const page = await open('', { ...calm, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await page.locator('.key', { hasText: '2x' }).tap();
    await counterShows(page, BOAT / 2, '2x by touch');
    await page.locator('#more').tap();
    assert.equal(await text(page, 'hoursOut'), '1 h 15 m');
    await page.locator('.day').nth(3).tap();
    assert.match(await text(page, 'card'), /Day 4 of/);
    await page.locator('#week button').first().tap();
    assert.ok((await text(page, 'finDate')).length > 0);
    await page.fill('#start', '2028-02-29');
    assert.match(await text(page, 'finInfo'), /Wed 1 Mar|Tue 29 Feb/);
    assert.equal(longDate('2028-02-29'), 'Tuesday 29 February 2028');
    await page.context().close();
  });

  assert.deepEqual(problems, []);
  assert.deepEqual(outside, []);
  console.log('ok  no page errors and no requests to other sites');
} finally {
  await browser.close();
}
