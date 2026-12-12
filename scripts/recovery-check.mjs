/** Headed installed MV3 scroll recovery checks. */
import assert from 'node:assert/strict';
import { checkMotion } from './motion-check.mjs';
import { wordPoint } from './pointer-session.mjs';

const sessions = await checkMotion(
  {
    report: 'recovery/evidence.json',
    fixture: 'pointer',
    headed: true,
    conditions:
      'Real wheel, keyboard, scrollbar and pointer events. The continuous clip runs at normal speed. Stage screenshots use Pause on a separate entrance.',
    visibility: 'Controlled visibility events.',
  },
  async ({ page, url, personality, result, summon, shot, debug, openedAt }) => {
    result.checks = [];
    await page.evaluate(() => {
      const label = document.createElement('div');
      label.id = 'capture-label';
      label.dataset.cr4wlerIgnore = '';
      label.style.cssText =
        'position:fixed;top:55px;left:64px;color:#344842;font:14px system-ui;pointer-events:none';
      document.body.append(label);
    });
    const { inspect } = await summon();
    await inspect(`(() => {
        globalThis.recoveryTrace=[];globalThis.recoveryStage='arrival';globalThis.freezePhase=null;
        globalThis.recoveryInputs=[];let pending=null;
        window.addEventListener('pointermove',e=>{pending={at:performance.now(),x:e.clientX,y:e.clientY};recoveryInputs.push(pending);});
        const e=__cr4wler,frame=e.frame;
        e.frame=now=>{
          frame(now);if(!e.spider)return;
          const rig=e.spider.diagnostics;
          const attention=e.spider.pose?.attention;
          if(pending&&attention&&pending.x===attention.x&&pending.y===attention.y){pending.feedbackMs=performance.now()-pending.at;pending=null;}
          recoveryTrace.push({at:performance.now(),stage:recoveryStage,mode:e.mode,rig,edge:e.edgeDirection,scroll:scrollY,nested:document.querySelector('#nested').scrollTop,grip:!!e.spider.pose?.grip,selector:e.spider.pose?.selector?.phase});
          document.querySelector('#capture-label').textContent='${personality} · '+recoveryStage+' · '+rig.recovery;
          if(freezePhase&&rig.reason==='scroll'&&rig.recovery===freezePhase){const r=e.spider.recovery;const ready=freezePhase==='anticipate'?r.elapsed>=r.anticipation*0.2:freezePhase==='flight'?r.elapsed>=r.anticipation+r.flight*('${personality}'==='feral'?0.5:0.78):r.elapsed>=r.anticipation+r.flight+r.landing*0.45;if(ready){freezePhase=null;e.pause();}}
        };
      })()`);
    await page.mouse.move(1320, 480);
    await page.waitForTimeout(2000);
    const startRecoveries = await inspect('__cr4wler.spider.diagnostics.recoveries');
    result.clipStartSeconds = (Date.now() - openedAt) / 1000;
    await inspect("recoveryStage='wheel burst and reversal'");
    for (let i = 0; i < 14; i++) {
      // Reverse early enough to catch Feral's short flight, then keep scrolling.
      await page.mouse.wheel(0, i < 2 ? 330 : i < 5 ? -180 : i < 9 ? 330 : -310);
      await page.waitForTimeout(30);
    }
    // The last wheel event may arrive after mouse.wheel resolves. Aim only
    // once the real manual-scroll priority window has ended.
    const wheelDeadline = Date.now() + 2500;
    while (
      await inspect('performance.now() < __cr4wler.manualUntil || __cr4wler.spider.recovering')
    ) {
      assert.ok(Date.now() < wheelDeadline, 'manual scrolling should release control');
      await page.waitForTimeout(20);
    }
    assert.equal(await inspect('__cr4wler.spider.diagnostics.recoveries'), startRecoveries + 1);
    assert.equal(await inspect('__cr4wler.spider.recovering'), false);
    await inspect("recoveryStage='next pointer input'");
    const aim = await wordPoint(page, 'target-b', personality);
    await page.mouse.move(aim.x, aim.y);
    const pointerDeadline = Date.now() + 1800;
    while (
      !(await inspect(
        "[__cr4wler.candidate, ...__cr4wler.fragments.map(r=>r.target)].some(t=>t?.element.id==='target-b' && t.text==='Blue')",
      ))
    ) {
      assert.ok(
        Date.now() < pointerDeadline,
        JSON.stringify(
          await inspect(
            '({mode:__cr4wler.mode,pointer:__cr4wler.pointer,pointerActive:__cr4wler.pointerActive,safe:__cr4wler.pointerSafe,hover:__cr4wler.hover?.target.element.id,candidate:__cr4wler.candidate?.element.id,current:__cr4wler.current?.target.element.id,now:performance.now(),manualUntil:__cr4wler.manualUntil,scroll:scrollY,inputs:recoveryInputs})',
          ),
        ),
      );
      await page.waitForTimeout(20);
    }
    await page.waitForTimeout(700);
    result.clipDurationSeconds = (Date.now() - openedAt) / 1000 - result.clipStartSeconds;
    result.checks.push('one bounded wheel/reversal entrance, then next real pointer hunt');
    await page.mouse.move(1320, 480);
    await page.waitForTimeout(900);
    // Frozen screenshots come from a second real navigation entrance, outside the continuous clip.
    for (const phase of ['anticipate', 'flight', 'land']) {
      await page.mouse.move(1320, 480);
      await page.evaluate(() => scrollTo(0, 0));
      await page.waitForTimeout(1100);
      await inspect(`recoveryStage='stage pixel ${phase}';freezePhase='${phase}'`);
      await page.mouse.wheel(0, 600);
      const deadline = Date.now() + 3000;
      while (!(await inspect('__cr4wler.paused'))) {
        assert.ok(Date.now() < deadline, `pause ${phase}`);
        await page.waitForTimeout(10);
      }
      const frozen = await inspect(
        '({elapsed:__cr4wler.spider.diagnostics.recoveryElapsed,body:__cr4wler.spider.position,feet:__cr4wler.spider.feet,thread:__cr4wler.spider.diagnostics.thread})',
      );
      await shot(phase);
      await page.waitForTimeout(120);
      assert.deepEqual(
        await inspect(
          '({elapsed:__cr4wler.spider.diagnostics.recoveryElapsed,body:__cr4wler.spider.position,feet:__cr4wler.spider.feet,thread:__cr4wler.spider.diagnostics.thread})',
        ),
        frozen,
      );
      await inspect('__cr4wler.pause()');
      await page.waitForTimeout(1100);
    }
    result.checks.push('real Pause/Resume in all three stages, actual stage pixels');
    await inspect("recoveryStage='PageDown'");
    await page.keyboard.press('PageDown');
    await page.waitForTimeout(1100);
    assert.equal(await inspect('__cr4wler.edgeDirection'), 0);
    // Native scrollbar thumb drag: no scrollTo substitute for this check.
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(1100);
    await inspect("recoveryStage='native scrollbar drag'");
    const beforeDrag = await page.evaluate(() => scrollY);
    await page.mouse.move(1433, 70);
    await page.mouse.down();
    await page.mouse.move(1433, 420, { steps: 9 });
    await page.mouse.up();
    await page.waitForTimeout(1100);
    const afterDrag = await page.evaluate(() => scrollY);
    assert.ok(afterDrag > beforeDrag + 500, 'actual scrollbar drag must move the document');
    const dragStop = afterDrag;
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => scrollY), dragStop);
    result.checks.push('PageDown and actual native scrollbar drag yield navigation ownership');
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(1100);
    await page.locator('#nested').evaluate((el) => {
      el.scrollTop = 0;
    });
    await page.waitForTimeout(200);
    await inspect("recoveryStage='nested wheel'");
    const nested = await page.locator('#nested').boundingBox();
    await page.mouse.move(nested.x + 200, nested.y + 90);
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(1000);
    assert.ok((await page.locator('#nested').evaluate((el) => el.scrollTop)) > 0);
    assert.equal(await page.evaluate(() => scrollY), 0);
    await page.setViewportSize({ width: 1200, height: 850 });
    await page.waitForTimeout(300);
    await debug.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1.2 });
    await page.waitForTimeout(300);
    await debug.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.waitForTimeout(300);
    result.checks.push(
      'nested wheel, resize and CDP page-scale zoom; native UI zoom not demonstrated',
    );
    await inspect(
      "recoveryStage='controlled background';Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))",
    );
    const time = await inspect('__cr4wler.time');
    await page.waitForTimeout(120);
    assert.equal(await inspect('__cr4wler.time'), time);
    await inspect("delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))");
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(200);
    assert.equal(await inspect('__cr4wler.spider.recovering'), false);
    assert.equal(await inspect('__cr4wler.spider.diagnostics.thread'), 0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.waitForTimeout(300);
    result.trace = await inspect('recoveryTrace');
    result.inputs = await inspect('recoveryInputs');
    const burst = result.trace.filter((x) => x.stage === 'wheel burst and reversal');
    const moving = burst
      .slice(1)
      .flatMap((x, i) =>
        x.scroll !== burst[i].scroll && x.rig.reason === 'scroll'
          ? [Math.sign(x.scroll - burst[i].scroll)]
          : [],
      );
    assert.ok(moving.includes(1) && moving.includes(-1), 'actual reversal occurs during recovery');
    const active = result.trace.filter((x) => x.rig.reason === 'scroll');
    assert.ok(active.length > 15);
    assert.ok(active.every((x) => !x.grip && !x.selector && x.edge === 0));
    assert.ok(
      result.trace.every(
        (x) =>
          x.rig.finite &&
          x.rig.maxReach <= x.rig.reachLimit + 0.01 &&
          x.rig.maxBoneLength <= x.rig.boneLimit + 0.01,
      ),
    );
    await page.keyboard.press('Escape');
    assert.equal(
      await page.locator('#protected-input').inputValue(),
      'Native editing stays available',
    );
    assert.equal(page.url(), url);
  },
);
console.log(sessions.map(({ personality, checks }) => ({ personality, checks })));
