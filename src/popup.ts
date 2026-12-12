import { copy, spiderTypes } from './vocabulary';
import { intensityLabel, statusLabel, paintCopy } from './messaging';
import { Spider } from './spider';
import { settingsFrom, touchOnlyMedia, type Command, type Settings, type Status } from './types';
import { loadPreferences, savePreferences, needsHint, rememberHint } from './preferences';

paintCopy();
let settings = loadPreferences();
const controls = document.querySelector('fieldset')!,
  choices = document.querySelectorAll<HTMLButtonElement>('[data-personality]'),
  summon = document.querySelector<HTMLButtonElement>('#summon')!,
  pause = document.querySelector<HTMLButtonElement>('#pause')!,
  restore = document.querySelector<HTMLButtonElement>('#restore')!,
  status = document.querySelector<HTMLElement>('#status')!,
  slider = document.querySelector<HTMLInputElement>('#intensity')!,
  follow = document.querySelector<HTMLInputElement>('#follow-mouse')!,
  level = document.querySelector<HTMLOutputElement>('#level')!;
const preview = new Spider(document.querySelector<HTMLCanvasElement>('#specimen-preview')!);
preview.resize(318, 146, devicePixelRatio);
const touchOnly = matchMedia(touchOnlyMedia);
const tab = chrome.tabs
  .query({ active: true, currentWindow: true })
  .then(([current]) => current?.id)
  .catch(() => undefined);
let revision = 0;
let commands: Promise<Status | void> = Promise.resolve();

function paintSettings() {
  const type = spiderTypes[settings.personality];
  document.querySelector('#specimen-type')!.textContent = type.name;
  document.querySelector('#type-description')!.textContent = type.description;
  preview.update(0, { x: 159, y: 73 }, { ...settings, reducedMotion: true });
  preview.render();
  for (const button of choices)
    button.setAttribute(
      'aria-pressed',
      String(button.dataset.personality === settings.personality),
    );
  slider.value = String(Math.round(settings.intensity * 100));
  follow.checked = settings.followMouse;
  level.value = intensityLabel(settings.intensity);
}
function showActions(message: string, state?: Status) {
  const active = !!state?.active;
  summon.hidden = active;
  summon.disabled = active || state?.phase === 'occupied';
  pause.textContent = state?.paused ? copy.resume : copy.pause;
  pause.hidden = pause.disabled = restore.hidden = restore.disabled = !active;
  status.textContent = message;
}

// Serialize actions on the tab that opened the popup. Only the latest reply
// can update the form, including while the user is dragging the slider.
function send(action: Command['action']) {
  const request = ++revision;
  const snapshot = { ...settings };
  const command: Command =
    action === 'summon'
      ? { type: 'CR4WLER', action, settings: snapshot, firstUse: needsHint() }
      : action === 'configure'
        ? { type: 'CR4WLER', action, settings: snapshot }
        : { type: 'CR4WLER', action };
  commands = commands.then(async () => {
    const tabId = await tab;
    if (tabId === undefined) return showActions(copy.noTab);
    let injecting = action === 'summon';
    try {
      if (injecting) {
        await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
        injecting = false;
      }
      const s = await chrome.tabs.sendMessage<Command, Status>(tabId, command);
      if (
        typeof s?.active !== 'boolean' ||
        (action === 'summon' && !s.active && s.phase !== 'occupied')
      )
        throw Error('Missing acknowledgement');
      if (action === 'summon' && s.active) rememberHint();
      if (request !== revision) return;
      if (s.active) {
        settings = settingsFrom(s);
        paintSettings();
      }
      showActions(statusLabel(s, touchOnly.matches), s);
      return s;
    } catch {
      // A tab without a visitor has no listener until the first explicit Summon.
      if (request !== revision || action === 'status' || (action === 'configure' && !summon.hidden))
        return;
      return showActions(injecting ? copy.unavailable : copy.failed);
    }
  });
  return commands;
}

async function act(action: 'summon' | 'pause' | 'restore') {
  if (controls.disabled) return;
  controls.disabled = summon.disabled = pause.disabled = restore.disabled = true;
  if (action === 'summon') status.textContent = 'Summoning…';
  const reply = await send(action);
  if (
    action === 'summon' &&
    reply?.active &&
    chrome.extension.getViews({ type: 'popup' }).includes(window)
  ) {
    window.close();
    return;
  }
  controls.disabled = false;
}
function changed() {
  savePreferences(settings);
  paintSettings();
  void send('configure');
}
summon.addEventListener('click', () => void act('summon'));
pause.addEventListener('click', () => void act('pause'));
restore.addEventListener('click', () => void act('restore'));
for (const button of choices)
  button.addEventListener('click', () => {
    settings.personality = button.dataset.personality as Settings['personality'];
    changed();
  });
slider.addEventListener('input', () => {
  revision++;
  settings.intensity = Number(slider.value) / 100;
  level.value = intensityLabel(settings.intensity);
  savePreferences(settings);
});
slider.addEventListener('change', changed);
follow.addEventListener('change', () => {
  settings.followMouse = follow.checked;
  changed();
});
paintSettings();
void send('status');
