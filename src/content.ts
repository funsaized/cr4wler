import { Cr4wler } from './engine';
import type { Command } from './types';
// executeScript can be invoked repeatedly; one isolated-world controller per document.
const scope = globalThis as typeof globalThis & { __cr4wler?: Cr4wler };
if (!scope.__cr4wler) {
  const engine = new Cr4wler();
  scope.__cr4wler = engine;
  chrome.runtime.onMessage.addListener((message: Command, _sender, respond) => {
    if (message?.type !== 'CR4WLER') return;
    switch (message.action) {
      case 'summon':
        return respond(engine.summon(message.settings, message.firstUse));
      case 'restore':
        return respond(engine.restore());
      case 'pause':
        return respond(engine.pause());
      case 'configure':
        return respond(engine.configure(message.settings));
      case 'status':
        return respond(engine.status());
      default:
        message satisfies never;
    }
  });
}
