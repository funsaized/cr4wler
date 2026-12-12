/** Installed MV3 pointer and navigation checks. */
import assert from 'node:assert/strict';
import { checkMotion } from './motion-check.mjs';

const sessions = await checkMotion(
  {
    report: 'pursuit/evidence.json',
    fixture: 'pointer',
    conditions:
      'Event receipt to completed canvas draw during capture. Hardware presentation time is excluded.',
    visibility: 'Controlled visibility and blur events.',
  },
  async ({ page, url, personality, result, summon, shot }) => {
    await page.evaluate(() => {
      globalThis.nativeClicks = 0;
      document
        .querySelector('#native-button')
        .addEventListener('click', () => globalThis.nativeClicks++);
      const ring = document.createElement('div');
      ring.dataset.cr4wlerIgnore = '';
      ring.style.cssText =
        'position:fixed;z-index:2147483646;pointer-events:none;width:18px;height:18px;border:2px solid #dd5c32;border-radius:50%;transform:translate(-50%,-50%)';
      document.body.append(ring);
      window.addEventListener('pointermove', (e) => {
        ring.style.left = e.clientX + 'px';
        ring.style.top = e.clientY + 'px';
      });
    });
    const { popup, inspect } = await summon();
    await inspect(`(() => {
        globalThis.pursuitTrace=[];globalThis.pursuitInputs=[];globalThis.pursuitStage='arrival';
        let pending=null;window.addEventListener('pointermove',event=>{
          pending={at:performance.now(),x:event.clientX,y:event.clientY,stage:pursuitStage};
          pursuitInputs.push(pending);
        });
        const e=__cr4wler,frame=e.frame;
        e.frame=now=>{
          frame(now);if(!e.host)return;
          const attention=e.spider.pose?.attention;
          if(pending&&attention&&attention.x===pending.x&&attention.y===pending.y){pending.feedbackMs=performance.now()-pending.at;pending=null;}
          const rig=e.spider.diagnostics;
          pursuitTrace.push({at:performance.now(),stage:pursuitStage,mode:e.mode,
            candidate:e.candidate?.element.id,impact:e.current?.target.element.id,
            selector:e.spider.pose?.selector?.phase,body:e.spider.position,
            speed:e.pointerSpeed,edge:e.edgeDirection,edgeVelocity:e.edgeVelocity,
            scroll:scrollY,nested:document.querySelector('#nested').scrollTop,
            finite:rig.finite,reach:rig.maxReach/rig.reachLimit,bone:rig.maxBoneLength/rig.boneLimit});
        };
      })()`);
    const stage = async (name) => {
      await inspect(`globalThis.pursuitStage=${JSON.stringify(name)}`);
      await page.locator('header').evaluate((el, text) => {
        el.textContent = text;
      }, `${personality.toUpperCase()} · ${name} · real pointer ring / recording label`);
    };
    const wait = async (expression) => {
      const deadline = Date.now() + 12000;
      while (!(await inspect(expression))) {
        assert.ok(Date.now() < deadline, `timeout: ${expression}`);
        await page.waitForTimeout(12);
      }
    };
    const aim = async (source, offset = 80) => {
      const r = await page.locator('#' + source).boundingBox();
      await page.mouse.move(r.x + offset, r.y + 14);
    };
    const restart = async () => {
      await page.keyboard.press('Escape');
      await popup.reload();
      await popup.locator('#summon').click();
      await page.bringToFront();
      await page.waitForTimeout(1600);
    };
    await page.waitForTimeout(1700);
    await stage('slow-tracking');
    const r = await page.locator('#track').boundingBox();
    for (let i = 0; i < 22; i++) {
      await page.mouse.move(r.x + 60 + i * 6, r.y + 14);
      await page.waitForTimeout(50);
    }
    await shot('slow-tracking');
    await restart();
    await stage('fast-sweeps-reversals');
    for (let i = 0; i < 16; i++) {
      await page.mouse.move(i % 2 ? 220 : 820, 404 + (i % 2) * 6);
      await page.waitForTimeout(35);
    }
    await shot('fast-reversal');
    assert.equal(await inspect('__cr4wler.fragments.length'), 0);
    await stage('exact-hover-and-jitter');
    await aim('target-a');
    const a = await page.locator('#target-a').boundingBox();
    for (let i = 0; i < 8; i++) {
      await page.mouse.move(a.x + 80 + (i % 2 ? 1 : -1), a.y + 14);
      await page.waitForTimeout(15);
    }
    await wait('__cr4wler.mode === "prepare"');
    await shot('exact-prepare');
    await wait('__cr4wler.mode === "strike"');
    await aim('target-b');
    await shot('committed-redirect');
    await wait('__cr4wler.candidate?.element.id === "target-b"');
    assert.equal(await inspect('__cr4wler.fragments[0].target.element.id'), 'target-a');
    await stage('pause-interruption');
    await page.locator('[data-cr4wler-root] .pause').focus();
    await wait('__cr4wler.mode === "prepare"');
    await page.keyboard.press('Enter');
    const frozen = await inspect('({phase:__cr4wler.phaseTime,mode:__cr4wler.mode})');
    await page.waitForTimeout(250);
    assert.deepEqual(await inspect('({phase:__cr4wler.phaseTime,mode:__cr4wler.mode})'), frozen);
    await shot('paused');
    await stage('paused-species-change');
    const alternate = personality === 'feral' ? 'dreamy' : 'feral';
    await popup.locator(`[data-personality="${alternate}"]`).click();
    await page.bringToFront();
    assert.equal(
      await inspect(
        '!!__cr4wler.spider.pose.selector || !!__cr4wler.spider.pose.grip || !!__cr4wler.candidate',
      ),
      false,
    );
    await shot('paused-species-change');
    await popup.locator(`[data-personality="${personality}"]`).click();
    await page.bringToFront();
    await restart();
    await stage('nested-edge');
    const n = await page.locator('#nested').boundingBox();
    await page.mouse.move(n.x + 300, n.y + n.height - 5);
    await page.waitForTimeout(1200);
    await shot('nested-edge');
    assert.ok((await page.locator('#nested').evaluate((el) => el.scrollTop)) > 50);
    assert.equal(await page.evaluate(() => scrollY), 0);
    await stage('manual-wheel-override');
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(350);
    const top = await page.locator('#nested').evaluate((el) => el.scrollTop);
    await page.waitForTimeout(500);
    assert.equal(await page.locator('#nested').evaluate((el) => el.scrollTop), top);
    await shot('manual-override');
    await stage('nested-boundary');
    await page.locator('#nested').evaluate((el) => {
      el.scrollTop = el.scrollHeight - el.clientHeight - 5;
    });
    await page.waitForTimeout(950);
    await page.mouse.move(n.x + 300, n.y + 100);
    await page.mouse.move(n.x + 300, n.y + n.height - 5);
    await page.waitForTimeout(600);
    await shot('nested-boundary');
    assert.equal(await page.evaluate(() => scrollY), 0);
    await stage('native-controls');
    await page.locator('#native-button').click();
    await page.locator('#protected-input').fill('User edit survives Reset');
    assert.equal(await page.evaluate(() => globalThis.nativeClicks), 1);
    await shot('native-controls');
    await page.locator('#native-link').click();
    assert.ok(page.url().endsWith('#destination'));
    await stage('document-edge');
    await page.waitForTimeout(1100);
    const before = await page.evaluate(() => scrollY);
    await page.mouse.move(1000, 500);
    await page.mouse.move(1000, 995);
    await page.waitForTimeout(1200);
    await shot('document-edge');
    assert.ok((await page.evaluate(() => scrollY)) > before + 50);
    await stage('PageDown-override');
    await page.keyboard.press('PageDown');
    await page.waitForTimeout(600);
    const manual = await page.evaluate(() => scrollY);
    await page.waitForTimeout(450);
    assert.equal(await page.evaluate(() => scrollY), manual);
    await shot('PageDown-override');
    await stage('controlled-blur');
    await page.mouse.move(1000, 500);
    await page.mouse.move(1000, 995);
    await page.waitForTimeout(400);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await page.waitForTimeout(180);
    const blurred = await page.evaluate(() => scrollY);
    await page.waitForTimeout(350);
    assert.equal(await page.evaluate(() => scrollY), blurred);
    await shot('controlled-blur');
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await shot('reduced-motion');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#protected-input').inputValue(), 'User edit survives Reset');
    result.trace = await inspect('pursuitTrace');
    result.inputs = await inspect('pursuitInputs');
    for (const f of result.trace) {
      assert.ok(f.finite);
      assert.ok(f.reach <= 1.001);
      assert.ok(f.bone <= 1.001);
    }
    const latencies = result.inputs
      .filter((i) => i.feedbackMs !== undefined)
      .map((i) => i.feedbackMs)
      .sort((a, b) => a - b);
    result.feedbackMs = {
      samples: latencies.length,
      p50: latencies[Math.floor(latencies.length * 0.5)],
      p95: latencies[Math.floor(latencies.length * 0.95)],
      max: latencies.at(-1),
    };
    assert.equal(page.url(), url + '#destination');
  },
);
console.log(sessions.map(({ personality, feedbackMs }) => ({ personality, feedbackMs })));
