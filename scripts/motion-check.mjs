import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdtemp, mkdir, rm, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { inspectExtension, openControls } from './inspect-extension.mjs';
import { serve, serverOrigin } from './serve.mjs';

/** The four motion checks exercise the same unpacked extension and toolbar gesture.
 * Each visit owns its setup and actions. Every visit must leave the fixture intact. */
export async function checkMotion({ fixture, report, headed = false, ...notes }, visit) {
  const file = join('artifacts/extension-evidence', report);
  const directory = dirname(file);
  await mkdir(directory, { recursive: true });
  const viewport = { width: 1440, height: 1000 };
  const evidence = {
    fixture,
    headed,
    viewport,
    base: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
    contentSha256: createHash('sha256')
      .update(await readFile('dist/content.js'))
      .digest('hex'),
    ...notes,
    sessions: [],
    passed: false,
  };
  const profile = await mkdtemp(join(tmpdir(), 'cr4wler-motion-'));
  const server = await serve();
  const url = `${serverOrigin(server)}/${fixture}.html?autostart=off`;
  let context;
  try {
    context = await chromium.launchPersistentContext(profile, {
      channel: 'chromium',
      headless: !headed,
      viewport,
      recordVideo: { dir: join(directory, 'raw'), size: viewport },
      ignoreDefaultArgs: ['--disable-extensions'],
      args: ['--enable-unsafe-extension-debugging'],
    });
    const browser = context.browser();
    evidence.browser = browser.version();
    const cdp = await browser.newBrowserCDPSession();
    const { id } = await cdp.send('Extensions.loadUnpacked', { path: resolve('dist') });
    // Headed Chromium exits when its last tab closes.
    if (!headed) for (const page of context.pages()) await page.close();
    for (const personality of ['curious', 'feral', 'dreamy']) {
      const page = await context.newPage();
      const openedAt = Date.now();
      const video = page.video();
      const result = { personality, passed: false, screenshots: [] };
      evidence.sessions.push(result);
      let popup;
      try {
        await page.goto(url);
        const original = await page.locator('main').innerHTML();
        const requests = [],
          errors = [];
        page.on('request', (r) => requests.push(r.url()));
        page.on('pageerror', (e) => errors.push(e.message));
        await page.evaluate(() => {
          globalThis.siteActions = 0;
          for (const event of ['click', 'input', 'change', 'submit'])
            document
              .querySelector('main')
              .addEventListener(event, () => globalThis.siteActions++, true);
        });
        const debug = await context.newCDPSession(page);
        const summon = async () => {
          popup = await openControls(page, cdp, id);
          await popup.locator(`[data-personality="${personality}"]`).click();
          await popup.locator('#follow-mouse').check();
          await popup.locator('#summon').click();
          await page.bringToFront();
          await page.waitForSelector('[data-cr4wler-root]');
          return { popup, inspect: await inspectExtension(debug) };
        };
        // Capture the current frame without a stability wait or changing the caret.
        const shot = async (stage) => {
          const pixels = await debug.send('Page.captureScreenshot', {
            format: 'png',
            captureBeyondViewport: false,
            fromSurface: true,
          });
          const name = `${personality}-${stage}.png`;
          await writeFile(join(directory, name), Buffer.from(pixels.data, 'base64'));
          result.screenshots.push(name);
        };
        await visit({ page, url, summon, shot, debug, openedAt, personality, result });
        assert.equal(await page.locator('[data-cr4wler-root]').count(), 0);
        assert.equal(await page.locator('main').innerHTML(), original);
        assert.equal(await page.evaluate(() => globalThis.siteActions), 0);
        assert.deepEqual(requests, []);
        assert.deepEqual(errors, []);
        await debug.detach();
        await page.close();
        await popup.close();
        result.motion = await saveMotion(video, directory, personality, result);
        result.passed = true;
        console.log(`Verified ${personality} on ${fixture}.html`);
      } catch (error) {
        result.error = error.message;
        if (!page.isClosed())
          await page
            .screenshot({ path: join(directory, `${personality}-failure.png`), caret: 'initial' })
            .catch(() => {});
        throw error;
      }
    }
    evidence.passed = true;
    return evidence.sessions;
  } finally {
    await context?.close();
    server.close();
    await rm(profile, { recursive: true, force: true });
    await writeFile(file, JSON.stringify(evidence, null, 2) + '\n');
  }
}

/** Save one capture at two speeds. Only a frame-accurate trim needs an encode. */
export async function saveMotion(video, directory, name, clip) {
  const normal = `${name}-normal.webm`;
  const slow = `${name}-slow.webm`;
  const path = `${directory}/${normal}`;
  if (clip?.clipStartSeconds !== undefined && clip.clipDurationSeconds) {
    execFileSync('ffmpeg', [
      '-v',
      'error',
      '-y',
      '-ss',
      String(clip.clipStartSeconds),
      '-i',
      await video.path(),
      '-t',
      String(clip.clipDurationSeconds),
      '-an',
      '-c:v',
      'libvpx-vp9',
      '-deadline',
      'realtime',
      '-cpu-used',
      '6',
      '-threads',
      '2',
      '-crf',
      '30',
      '-b:v',
      '0',
      path,
    ]);
  } else {
    await video.saveAs(path);
  }
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-i',
    path,
    '-an',
    '-c:v',
    'copy',
    '-bsf:v',
    'setts=pts=3*PTS:dts=3*DTS:duration=3*DURATION',
    `${directory}/${slow}`,
  ]);
  return { normal, slow, method: 'Same frames, held three times as long.' };
}
