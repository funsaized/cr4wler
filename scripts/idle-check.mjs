/** Installed MV3 idle checks with controlled RNG choices. */
import assert from 'node:assert/strict';
import { checkMotion } from './motion-check.mjs';

const sessions = await checkMotion(
  {
    report: 'idle/result.json',
    fixture: 'idle',
    conditions:
      'A stationary pointer stays on the protected input at (144, 260) for 26 seconds. Only the idle gesture sequence is seeded.',
  },
  async ({ page, url, personality, result, summon, shot, openedAt }) => {
    await page.mouse.move(-10, -10);
    result.seed = personality === 'curious' ? 42 : 7;
    result.actions = [];
    const { inspect } = await summon();
    await inspect(`(() => {
        const e = __cr4wler, scheduler = e.spider.idleScheduler;
        scheduler.seed = ${result.seed}; scheduler.reset();
        globalThis.idleTrace = [];
        const frame = e.frame;
        e.frame = now => {
          const start = performance.now(); frame(now);
          if (e.spider && idleTrace.length < 4500) idleTrace.push({at:now,time:e.time,
            cost:performance.now()-start,mode:e.mode,count:e.fragments.length,pointer:e.pointerActive,
            rig:e.spider.diagnostics});
        };
      })()`);
    await page.mouse.move(144, 260);
    await page.waitForTimeout(3500);
    const clipAt = Date.now(),
      start = (clipAt - openedAt) / 1000;
    await shot('rest');
    const captured = new Set();
    while (Date.now() - clipAt < 26000) {
      const state = await inspect(
        '({idle:__cr4wler.spider.diagnostics.idle, pointer:__cr4wler.pointerActive,count:__cr4wler.fragments.length})',
      );
      assert.equal(
        state.pointer,
        true,
        'a real stationary pointer remains inside the protected input',
      );
      assert.equal(state.count, 0, 'idle does not destroy content');
      if (
        state.idle &&
        state.idle.elapsed / state.idle.duration > 0.4 &&
        !captured.has(state.idle.kind)
      ) {
        captured.add(state.idle.kind);
        result.actions.push({ kind: state.idle.kind, at: (Date.now() - clipAt) / 1000 });
        await shot(state.idle.kind);
      }
      await page.waitForTimeout(55);
    }
    result.idleTrace = await inspect('idleTrace');
    assert.equal(await page.evaluate(() => scrollY), 0, 'idle never scrolls');
    assert.ok(
      result.idleTrace
        .filter((x) => x.time > 3)
        .every(
          (x) =>
            x.rig.finite &&
            x.rig.maxReach <= x.rig.reachLimit + 0.01 &&
            x.rig.maxBoneLength <= x.rig.boneLimit,
        ),
    );
    const active = result.idleTrace.filter((x) => x.rig.idle);
    assert.ok(active.length > 20);
    assert.ok(active.every((x) => x.rig.legs.filter((l) => l.phase === 'stance').length >= 7));
    const expected =
      personality === 'curious'
        ? ['groom', 'probe']
        : personality === 'feral'
          ? ['crouch', 'orient', 'reposition']
          : ['reposition', 'sway', 'tend'];
    assert.deepEqual(
      [...captured].sort(),
      expected.sort(),
      'pixels captured for each species gesture',
    );
    // Interrupt the next naturally scheduled gesture with a real page pointer.
    const deadline = Date.now() + 14000;
    while (!(await inspect('__cr4wler.spider.diagnostics.idle?.elapsed > 0.2'))) {
      assert.ok(Date.now() < deadline);
      await page.waitForTimeout(30);
    }
    const before = await inspect('__cr4wler.spider.diagnostics.idle');
    const aim = await page.locator('#target').evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x + 80, y: r.y + 14 };
    });
    await page.mouse.move(aim.x, aim.y);
    await page.waitForTimeout(55);
    assert.equal(await inspect('__cr4wler.spider.diagnostics.idle'), null);
    await shot('interrupt');
    await page.waitForFunction(
      () => document.querySelector('[data-cr4wler-root]')?.dataset.phase === 'prepare',
      null,
      { polling: 'raf', timeout: 10000 },
    );
    await shot('prepare-after-idle');
    await page.waitForFunction(
      () =>
        document
          .querySelector('[data-cr4wler-root]')
          ?.shadowRoot.querySelector('.piece[data-phase="aftermath"]'),
      null,
      { timeout: 10000 },
    );
    result.interruption = {
      before,
      target: await inspect('__cr4wler.fragments[0].target.element.id'),
      count: await inspect('__cr4wler.fragments.length'),
    };
    assert.equal(result.interruption.target, 'target');
    assert.equal(result.interruption.count, 1);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#protected').inputValue(), 'Keep this value');
    assert.equal(page.url(), url);
    result.clipDurationSeconds = 26;
    result.clipStartSeconds = start;
  },
);
console.log(sessions.map(({ personality, actions }) => ({ personality, actions })));
