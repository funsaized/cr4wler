import assert from 'node:assert/strict';

// Use the popup in a tab to drive repeatable tests. Only the real toolbar
// gesture may grant access, and each new site tab has to earn its own grant.
export async function openControls(page, cdp, id) {
  const popup = await page.context().newPage();
  await page.bringToFront();
  await popup.goto(`chrome-extension://${id}/popup.html`);
  const denied = await popup.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
      return '';
    } catch (error) {
      return error.message;
    }
  });
  assert.match(denied, /cannot access|permission/i, 'a fresh tab needs its own toolbar gesture');
  const { targetInfos } = await cdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
  const tab = targetInfos.find((t) => t.url === page.url());
  await cdp.send('Extensions.triggerAction', { id, targetId: tab.targetId });
  await popup.bringToFront();
  await page.bringToFront();
  return popup;
}

/** Inspect the installed content script in its own Chromium execution context.
 * No test hooks or per-frame diagnostic attributes are needed on the page. */
export async function inspectExtension(debug) {
  const worlds = [];
  debug.on('Runtime.executionContextCreated', ({ context }) => worlds.push(context.id));
  await debug.send('Runtime.enable');
  for (const contextId of worlds) {
    const inspect = async (expression) => {
      const { result, exceptionDetails } = await debug.send('Runtime.evaluate', {
        contextId,
        expression,
        returnByValue: true,
        awaitPromise: true,
      });
      if (exceptionDetails) throw new Error(JSON.stringify(exceptionDetails));
      return result.value;
    };
    if (await inspect('!!globalThis.__cr4wler')) return inspect;
  }
  throw new Error('Missing installed content script');
}
