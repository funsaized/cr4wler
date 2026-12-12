import { spiderTypes } from './vocabulary';
import { intensityLabel, statusLabel, paintCopy } from './messaging';
import { Cr4wler } from './engine';
import { touchOnlyMedia, type Settings, type Status } from './types';
import { loadPreferences, savePreferences } from './preferences';

type PlaygroundState = {
  engine: Cr4wler;
  initialized: boolean;
  bindings?: AbortController;
  resumeAfterCache?: Status;
};
const scope = globalThis as typeof globalThis & { __cr4wlerPlayground?: PlaygroundState };
// One controller per document survives repeated bundles, remounts and cached history returns.
const state = (scope.__cr4wlerPlayground ??= { engine: new Cr4wler(), initialized: false });
state.bindings?.abort();
state.engine.onControlsChange = undefined;
state.bindings = new AbortController();
const { signal } = state.bindings;

function initialize() {
  paintCopy();
  if (new URLSearchParams(location.search).get('theme') === 'night') {
    document.documentElement.dataset.theme = 'night';
    const themeLink = document.querySelector<HTMLAnchorElement>('#archive-theme');
    if (themeLink) {
      themeLink.href = 'reference.html';
      themeLink.textContent = 'Light mode';
    }
  }

  // An intentionally large, ordinary document exercises progressive discovery.
  // All fixture content is synthetic and built locally before activation.
  const appendix = document.querySelector('#reference-appendix');
  if (appendix && !appendix.firstElementChild) {
    const fragment = document.createDocumentFragment();
    const topics = [
      'Glass architecture',
      'A theory of small disturbances',
      'Footnotes for a passing comet',
      'The geometry of wandering',
      'Letters with an independent life',
      'An atlas of borrowed colors',
    ];
    for (let volume = 1; volume <= 60; volume++) {
      const section = document.createElement('section');
      section.id = `reference-volume-${volume}`;
      const heading = document.createElement('h2');
      heading.textContent = `Collected observations · volume ${String(volume).padStart(2, '0')}`;
      section.append(heading);
      const list = document.createElement('ol');
      list.start = (volume - 1) * 30 + 1;
      for (let item = 0; item < 30; item++) {
        const li = document.createElement('li');
        const author = document.createElement('span');
        author.textContent = `Vale, M.; Thread, E. (${2000 + (item % 26)}). `;
        const link = document.createElement('a');
        link.id = `reference-target-${volume}-${item + 1}`;
        link.href = `#reference-volume-${volume === 60 ? 1 : volume + 1}`;
        link.textContent = topics[(item + volume) % topics.length]!;
        const journal = document.createElement('i');
        journal.textContent = ` Journal of Digital Wildlife ${volume} (${item + 1}), `;
        const doi = document.createElement('a');
        doi.href = '#reference-top';
        doi.textContent = `doi:10.0000/thread.${volume}.${item + 1}`;
        const note = document.createElement('span');
        note.textContent = ' · Archive copy. Retrieved from a perfectly fictional library.';
        li.append(author, link, journal, doi, note);
        list.append(li);
      }
      section.append(list);
      fragment.append(section);
    }
    appendix.append(fragment);
  }

  const engine = state.engine;
  const summon = document.querySelector<HTMLButtonElement>('#demo-summon'),
    personality = document.querySelector<HTMLSelectElement>('#demo-personality'),
    intensity = document.querySelector<HTMLInputElement>('#demo-intensity'),
    follow = document.querySelector<HTMLInputElement>('#demo-follow'),
    level = document.querySelector<HTMLElement>('#demo-level'),
    status = document.querySelector<HTMLElement>('#demo-status');
  if (!summon || !personality || !intensity || !follow || !level || !status) return;
  personality.replaceChildren(
    ...Object.entries(spiderTypes).map(([key, type]) => new Option(type.name, key)),
  );
  const touchOnly = matchMedia(touchOnlyMedia);
  const description = document.querySelector('#demo-description');
  engine.onControlsChange = (s) => {
    personality.value = s.personality;
    intensity.value = String(Math.round(s.intensity * 100));
    follow.checked = s.followMouse;
    follow.disabled = touchOnly.matches;
    level.textContent = intensityLabel(s.intensity);
    summon.hidden = summon.disabled = s.active;
    status.textContent = statusLabel(s, touchOnly.matches);
    if (description) description.textContent = spiderTypes[s.personality].description;
  };
  function launch() {
    engine.summon();
  }
  summon.addEventListener('click', launch, { signal });
  const configure = () => {
    const settings: Settings = {
      personality: personality.value as Settings['personality'],
      intensity: Number(intensity.value) / 100,
      followMouse: follow.checked,
    };
    engine.configure(settings);
    savePreferences(settings);
  };
  personality.addEventListener('change', configure, { signal });
  follow.addEventListener('change', configure, { signal });
  intensity.addEventListener('input', configure, { signal });
  const menu = document.querySelector<HTMLDetailsElement>('#settings');
  if (menu) {
    const dismiss = (event: Event) => {
      if (menu.open && !event.composedPath().includes(menu)) menu.open = false;
    };
    document.addEventListener('pointerdown', dismiss, { signal });
    document.addEventListener('focusin', dismiss, { signal });
    window.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Escape' || !menu.open) return;
        event.stopPropagation();
        menu.open = false;
        menu.querySelector('summary')?.focus();
      },
      { capture: true, signal },
    );
  }
  document
    .querySelector('#fixture-form')
    ?.addEventListener('submit', (e) => e.preventDefault(), { signal });
  // The shared engine restores on pagehide. Remember only site activity/settings for BFCache.
  window.addEventListener(
    'pagehide',
    (event) => {
      state.resumeAfterCache = event.persisted ? engine.status() : undefined;
    },
    { capture: true, signal },
  );
  window.addEventListener(
    'pageshow',
    (event) => {
      const previous = state.resumeAfterCache;
      state.resumeAfterCache = undefined;
      if (event.persisted && previous?.active) {
        engine.summon(previous);
        if (previous.paused) engine.pause();
      }
    },
    { signal },
  );
  if (!state.initialized) {
    state.initialized = true;
    engine.configure(loadPreferences());
    // Explicit harness opt-out prevents a standalone engine competing with an installed extension.
    if (new URLSearchParams(location.search).get('autostart') !== 'off') launch();
  } else engine.onControlsChange(engine.status());
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initialize, {
    once: true,
    signal,
  });
} else {
  initialize();
}
