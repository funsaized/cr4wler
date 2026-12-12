/** Installed MV3 attack phases and interruption checks. */
import assert from 'node:assert/strict';
import { checkMotion } from './motion-check.mjs';

await checkMotion(
  {
    report: 'attack/result.json',
    fixture: 'anticipation',
    surface: 'Installed extension with a toolbar gesture on the synthetic attack fixture.',
  },
  async ({ page, url, personality, result, summon, shot }) => {
    await page.evaluate((personality) => {
      const label = document.querySelector('header');
      const labelFrame = () => {
        const text = `${personality.toUpperCase()} · ${document.querySelector('[data-cr4wler-root]')?.dataset.phase ?? 'reset'} · actual installed extension`;
        if (label.textContent !== text) label.textContent = text;
        requestAnimationFrame(labelFrame);
      };
      requestAnimationFrame(labelFrame);
    }, personality);
    const { popup, inspect } = await summon();
    // Read-only recording instrumentation; no hunt clock, geometry or source is changed.
    await inspect(`(() => {
        globalThis.attackTrace = [];
        const e = __cr4wler;
        const target = t => t && ({ id:t.element.id,text:t.text,start:t.range.startOffset,end:t.range.endOffset,rect:t.rect.toJSON() });
        function sample(at) {
          if(!e.host) { requestAnimationFrame(sample); return; }
          attackTrace.push({at,mode:e.mode,candidate:target(e.candidate),impact:target(e.current?.target),
            selector:JSON.parse(JSON.stringify(e.spider.pose?.selector ?? null)),
            count:e.fragments.length,settling:e.settling?.settleProgress,rig:e.spider.diagnostics});
          if(attackTrace.length<4000)requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
      })()`);
    const aim = async (source) => {
      const p = await page.locator('#' + source).evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.x + 80, y: r.y + 14 };
      });
      await page.mouse.move(p.x, p.y);
    };
    const phase = async (name) => {
      // Read the installed engine directly: a separate main-world RAF poll can
      // miss Feral's 90ms preparation under capture/encoder load.
      const deadline = Date.now() + 12000;
      while ((await inspect('__cr4wler.mode')) !== name) {
        assert.ok(Date.now() < deadline, `Timed out waiting for ${name}`);
        await page.waitForTimeout(8);
      }
    };
    await page.waitForTimeout(1500);
    const clipStart = Date.now();
    await aim('target-a');
    await phase('prepare');
    await shot('prepare');
    await phase('strike');
    // Capture visible displacement, after the initial commitment frame.
    const impactDeadline = Date.now() + 2000;
    while ((await inspect('__cr4wler.current?.progress ?? 1')) < 0.65) {
      assert.ok(Date.now() < impactDeadline, 'impact must advance');
      await page.waitForTimeout(8);
    }
    await shot('impact');
    await page.waitForFunction(() =>
      document
        .querySelector('[data-cr4wler-root]')
        ?.shadowRoot.querySelector('.piece[data-phase="aftermath"]'),
    );
    await phase('aftermath');
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    await shot('aftermath');
    result.firstHunt = await inspect('attackTrace.filter(x=>x.count<=1)');
    const lock = result.firstHunt.find((x) => x.mode === 'lock'),
      impact = result.firstHunt.find((x) => x.mode === 'strike');
    assert.equal(lock.candidate.text, impact.impact.text);
    assert.deepEqual(lock.candidate.rect, impact.impact.rect);
    assert.ok(result.firstHunt.some((x) => x.mode === 'prepare'));
    assert.ok(result.firstHunt.some((x) => x.mode === 'settle'));
    await page.keyboard.press('Escape');
    await popup.reload();
    await popup.locator('#summon').click();
    await page.bringToFront();
    await page.waitForTimeout(1500);
    await aim('target-b');
    await phase('prepare');
    await aim('target-a');
    await phase('strike');
    assert.equal(await inspect('__cr4wler.current.target.element.id'), 'target-a');
    assert.equal(await inspect('__cr4wler.fragments.length'), 1);
    await aim('target-b');
    const redirect = await inspect(
      '({current:__cr4wler.current?.target.element.id,selector:__cr4wler.spider.pose.selector?.phase,completed:__cr4wler.fragments[0]?.progress,next:__cr4wler.hover?.target.element.id,count:__cr4wler.fragments.length})',
    );
    if (redirect.current) {
      assert.equal(redirect.current, 'target-a');
      assert.equal(redirect.selector, 'strike');
    } else {
      // A real pointer round-trip may outlast the finite 180ms impact. It
      // must finish its owned mark before the latest source can commit.
      assert.equal(redirect.completed, 1);
      assert.equal(redirect.count, 1);
      assert.equal(redirect.next, 'target-b');
    }
    result.redirectCapturePhase = redirect.selector;
    await shot('committed-redirect');
    // Focus before the short Feral preparation window. Real keyboard activation
    // of the dock avoids waiting for pointer-click stability past its 90ms clock.
    await page.locator('[data-cr4wler-root] .pause').focus();
    await phase('prepare');
    assert.equal(await inspect('__cr4wler.candidate.element.id'), 'target-b');
    await page.keyboard.press('Enter');
    const frozen = await inspect(
      '({mode:__cr4wler.mode,time:__cr4wler.phaseTime,candidate:__cr4wler.candidate.text})',
    );
    await page.waitForTimeout(350);
    assert.deepEqual(
      await inspect(
        '({mode:__cr4wler.mode,time:__cr4wler.phaseTime,candidate:__cr4wler.candidate.text})',
      ),
      frozen,
    );
    await shot('paused');
    await page.locator('[data-cr4wler-root] .pause').click();
    await page.evaluate(() => (document.querySelector('#nested').scrollTop = 90));
    await page.waitForTimeout(80);
    assert.equal(await inspect('!!__cr4wler.candidate'), false);
    await shot('nested-scroll');
    await page.keyboard.press('Escape');
    assert.equal(page.url(), url);
    result.interruptions = {
      uncommittedReplacement: true,
      committedImpactThenLatest: true,
      pauseFrozen: true,
      nestedScrollCancel: true,
      resetExact: true,
    };
    result.clipDurationSeconds = (Date.now() - clipStart) / 1000;
  },
);
