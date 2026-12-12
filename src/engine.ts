import { copy, dockCopy, spiderTypes } from './vocabulary';
import { createActivityVoice } from './messaging';
import { Spider, type Point, type SpiderOptions } from './spider';
import {
  scanTargets,
  targetAtPoint,
  sameTarget,
  inViewport,
  fresh,
  valid,
  focusText,
  targetRect,
  visibleTextStyle,
  materialEligible,
  type Target,
} from './targets';
import { huntProfiles } from './hunt-profiles';
import { RuntimeQuality } from './runtime-quality';
import { PageSurfaces } from './surfaces';
import { BITMAP_PIXEL_LIMIT, readMaterial } from './materials';
import { materialGeometry, materialExtent } from './paint-geometry';
import {
  defaults,
  settingsFrom,
  touchOnlyMedia,
  type Settings,
  type Status,
  type Hunt,
  type Approach,
} from './types';
import {
  layoutShards,
  mount,
  rebuild,
  place,
  paint,
  draw,
  gripPosition,
  type Fragment,
  type Clip,
} from './effects';

type Aim = Pick<SpiderOptions, 'selector' | 'grip'>;

const RECORD_LIMIT = 512;
const DOM_LIMIT = 72;
const MARGIN = 150;
const darkColors = ['#66eaff', '#ff8ccc', '#bd9bff', '#ffb273', '#8effd1'] as const;
const lightColors = ['#00768c', '#ad256a', '#6541b8', '#ae4a15', '#117153'] as const;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const styles = `
:host{all:initial!important;position:fixed!important;inset:0!important;z-index:2147483646!important;pointer-events:none!important;contain:strict!important;color-scheme:dark!important;display:block!important;}
*{box-sizing:border-box}canvas,.pieces{position:absolute;inset:0;pointer-events:none}canvas{width:100%;height:100%}.piece{position:absolute;display:block;transform-origin:0 50%;pointer-events:none;user-select:none;white-space:pre}.shard{position:absolute;display:block;left:0;top:0;white-space:pre;transform-origin:0 50%;text-shadow:.65px .65px 0 #07102225;pointer-events:none}
.controls{position:absolute;bottom:20px;left:50%;transform:translateX(-50%);width:min(480px,100vw - 24px);display:grid;gap:10px;user-select:none;font:13px/1.35 system-ui,sans-serif;color:#eeeefa}
.dock,.tip{pointer-events:auto;display:flex;align-items:center;gap:8px;padding:7px 8px 7px 16px;background:#17151f;border:1px solid #494259;border-radius:16px;box-shadow:0 6px 22px #0005}
.dock{min-height:60px}.activity,.tip span{flex:1;color:#d5cfe4;overflow-wrap:anywhere}
button{flex:none;font:inherit;cursor:pointer;color:inherit;border:1px solid #554e67;background:#282433;border-radius:10px;width:74px;height:44px}
button:hover{border-color:#ccb7ff}button:focus-visible{outline:2px solid #c3ffa1;outline-offset:2px}
.restore{color:#c3ffa1}.tip button{width:44px;font-size:20px}.tip span{white-space:pre-line}
@media(max-width:500px){.activity{align-self:flex-start}}
@media(max-width:400px){.dock{padding:6px 6px 6px 10px;gap:6px;min-height:66px;line-height:1.3}button{width:68px}}
`;
export class Cr4wler {
  constructor(private readonly idleSeed?: number) {
    // A single per-visitor name for our highlights and masks, including on HTTP.
    const id = crypto.getRandomValues(new Uint32Array(4)).join('-');
    this.highlightName = `cr4wler-${id}`;
    this.maskAttribute = `data-cr4wler-mask-${id}`;
  }
  private activityVoice = createActivityVoice();
  onControlsChange?: (status: Status) => void;
  private hintShown = false;
  private focusReturn: HTMLElement | null = null;
  private touchOnly = matchMedia(touchOnlyMedia);
  private notify() {
    const status = this.status();
    this.onControlsChange?.(status);
    return status;
  }
  private host: HTMLDivElement | null = null;
  private pieces: HTMLDivElement | null = null;
  private overflow: HTMLCanvasElement | null = null;
  private spider: Spider | null = null;
  private settings: Settings = { ...defaults };
  private abort = new AbortController();
  private raf = 0;
  private resizeDirty = false;
  private pageMotionPending = false;
  private quality = new RuntimeQuality();
  private pageSurfaces = new PageSurfaces();
  private boundsRevision = 0;
  private boundsCache = new WeakMap<Target, number>();
  private nextBoundsCheck = 0;
  private discovery = new AbortController();
  private previous = 0;
  private time = 0;
  private paused = false;
  private hidden = false;
  private reduced = matchMedia('(prefers-reduced-motion: reduce)');
  private targets: Target[] = [];
  private scanning = false;
  private nextScan = 0;
  private nextChoice = 0;
  private fragments: Fragment[] = [];
  private hunt: Hunt = { phase: 'arrive' };
  private phaseTime = 0;
  // A previous mark may still be settling when the next pursuit starts.
  private settling: Fragment | null = null;
  private scanRevision = 0;
  private hover: { target: Target; at: number; anchor: Point } | null = null;
  private hoverCommittedAt = -100;
  private pointerActive = false;
  private pointerDirty = false;
  private pointerMoved = false;
  private pointerIntent: Point = { x: -1000, y: -1000 };
  private pointerInputAnchor: Point | null = null;
  private pointerAt = 0;
  private pointerSpeed = 0;
  private pointerSafe = false;
  private blurred = false;
  private manualUntil = 0;
  private idleInputUntil = 0;
  private manualAnchor: Point | null = null;
  private edge: {
    scroller: Element;
    direction: number;
    proximity: number;
    since: number;
    started: number;
    distance: number;
    velocity: number;
  } | null = null;
  private edgeRest: Point | null = null;
  private ownScroll: { target: Element; top: number; left: number } | null = null;
  private nextId = 1;
  private visibleCount = 0;

  private geometryDirty = false;
  private layoutDirty = false;
  private movedScrollers = new Set<Element>();
  private destination: Point = { x: innerWidth * 0.62, y: innerHeight * 0.38 };
  private pointer: Point = { x: -1000, y: -1000 };
  private pointerSurfaceOffset: Point = { x: scrollX, y: scrollY };
  private surfaceOffset: Point = { x: scrollX, y: scrollY };
  private surface: 'light' | 'dark' = 'dark';
  private highlight: Highlight | null = null;
  private selection: Highlight | null = null;
  private readonly highlightName: string;
  private readonly maskAttribute: string;
  private materialMaskStyle: CSSStyleDeclaration | null = null;
  private highlightStyle: HTMLStyleElement | null = null;
  private observer: MutationObserver | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private activity: HTMLElement | null = null;
  private pauseButton: HTMLButtonElement | null = null;
  private tip: HTMLElement | null = null;

  private get limitReached() {
    return this.fragments.length >= RECORD_LIMIT;
  }
  private get mode() {
    return this.hunt.phase;
  }
  private get current() {
    return this.hunt.phase === 'strike' ? this.hunt.record : null;
  }
  private get candidate() {
    return 'target' in this.hunt ? this.hunt.target : null;
  }
  private enter(hunt: Hunt) {
    this.hunt = hunt;
    this.phaseTime = 0;
    this.updateActivity();
  }
  private get phase(): Status['phase'] {
    // The demo and the isolated extension cannot share JS state. The overlay
    // itself identifies an existing visitor without looking inside its shadow root.
    if (!this.host)
      return document.querySelector(':root > [data-cr4wler-root]') ? 'occupied' : 'off';
    if (this.paused) return 'paused';
    if (this.reduced.matches) return 'quiet';
    if (this.limitReached && !this.current) return 'limit';
    return this.mode;
  }
  status(): Status {
    return {
      ...this.settings,
      active: !!this.host,
      paused: this.paused,
      reducedMotion: this.reduced.matches,
      fragments: this.fragments.length,
      visibleFragments: this.visibleCount,
      recordLimitReached: this.limitReached,
      phase: this.phase,
    };
  }
  configure(value: Partial<Settings>) {
    const followed = this.settings.followMouse;
    const previousType = this.settings.personality;
    this.settings = settingsFrom({ ...this.settings, ...value });
    if (!followed && this.following) this.cancelDiscovery();
    if (followed !== this.settings.followMouse || previousType !== this.settings.personality) {
      this.cancelCandidate();
      this.clearFollowIntent();
    }
    if (
      previousType !== this.settings.personality &&
      this.spider &&
      (this.paused || this.reduced.matches)
    )
      this.drawResting(this.spider);
    this.updateActivity();
    return this.notify();
  }
  summon(value?: Partial<Settings>, firstUse = false) {
    const status = value ? this.configure(value) : this.status();
    if (status.active || status.phase === 'occupied') return status;
    this.abort = new AbortController();
    this.discovery = new AbortController();
    this.quality = new RuntimeQuality();
    this.pageSurfaces = new PageSurfaces();
    this.boundsCache = new WeakMap();
    this.nextBoundsCheck = 0;
    this.paused = false;
    this.hidden = document.hidden;
    this.time = this.previous = 0;
    this.enter({ phase: 'arrive' });
    this.nextScan = this.nextChoice = 0;
    this.nextId = 1;
    this.blurred = false;
    this.clearFollowIntent();
    this.manualUntil = 0;
    this.idleInputUntil = 0;
    this.pointerInputAnchor = null;
    this.manualAnchor = null;
    this.pageMotionPending = false;
    this.focusReturn =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const { signal } = this.abort;
    this.mountVisitor(firstUse, signal);
    this.listenForInput(signal);
    this.watchPage(signal);
    this.updateActivity();
    this.resumeFrames();
    const active = this.notify();
    // A manual Summon replaces the focused button with the dock.
    if (this.focusReturn?.hidden) this.pauseButton?.focus({ preventScroll: true });
    return active;
  }

  private mountVisitor(firstUse: boolean, signal: AbortSignal) {
    this.host = document.createElement('div');
    this.host.dataset.cr4wlerIgnore = '';
    this.host.dataset.cr4wlerRoot = '';
    const root = this.host.attachShadow({ mode: 'open' });
    const css = document.createElement('style');
    css.textContent = styles;
    this.pieces = document.createElement('div');
    this.pieces.className = 'pieces';
    this.pieces.setAttribute('aria-hidden', 'true');
    const canvas = document.createElement('canvas');
    canvas.className = 'visitor';
    canvas.setAttribute('aria-hidden', 'true');
    const dock = document.createElement('div');
    const controls = document.createElement('div');
    controls.className = 'controls';
    dock.className = 'dock';
    dock.setAttribute('role', 'region');
    dock.setAttribute('aria-label', 'Cr4wler controls');
    const button = (name: string, label: string, action: () => void) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = name;
      el.textContent = label;
      el.addEventListener('click', action, { signal });
      return el;
    };
    this.activity = document.createElement('span');
    this.activity.className = 'activity';
    this.pauseButton = button('pause', copy.pause, () => this.pause());
    const restore = button('restore', copy.restore, () => this.restore());
    restore.title = copy.restoreTitle;
    dock.append(this.activity, this.pauseButton, restore);
    if (firstUse && !this.hintShown) {
      this.hintShown = true;
      const tip = document.createElement('div');
      tip.className = 'tip';
      tip.setAttribute('role', 'note');
      this.tip = document.createElement('span');
      this.updateHint();
      const dismiss = button('dismiss', '×', () => {
        this.pauseButton?.focus({ preventScroll: true });
        tip.remove();
        this.tip = null;
      });
      dismiss.setAttribute('aria-label', 'Dismiss first-use hint');
      tip.append(this.tip, dismiss);
      controls.append(tip);
    }
    controls.append(dock);
    root.append(css, this.pieces, canvas, controls);
    document.documentElement.append(this.host);
    this.spider = new Spider(canvas, this.idleSeed);
    this.surfaceOffset = { x: scrollX, y: scrollY };
    this.surface = this.detectSurface(document.body);
    this.resize();
    if ('highlights' in CSS && typeof Highlight !== 'undefined') {
      this.highlight = new Highlight();
      this.selection = new Highlight();
      // Mask wins over our chromatic selection if a strike starts in this frame.
      this.highlight.priority = 2;
      this.selection.priority = 1;
      CSS.highlights.set(this.highlightName, this.highlight);
      CSS.highlights.set(`${this.highlightName}-selection`, this.selection);
      this.highlightStyle = document.createElement('style');
      this.highlightStyle.dataset.cr4wlerIgnore = '';
      this.highlightStyle.textContent = `::highlight(${this.highlightName}){color:transparent;text-shadow:none}::highlight(${this.highlightName}-selection){color:${this.palette()[0]};background-color:${this.palette()[0]}1f;text-shadow:none}[${this.maskAttribute}="owned"]{filter:opacity(0)!important}`;
      document.documentElement.append(this.highlightStyle);
      const rule = this.highlightStyle.sheet?.cssRules[2];
      this.materialMaskStyle = rule instanceof CSSStyleRule ? rule.style : null;
    }
  }
  private updateHint() {
    if (this.tip)
      this.tip.textContent =
        (this.touchOnly.matches ? copy.hintTouch : copy.hintPointer) + '\n' + copy.restoreHelp;
  }
  private listenForInput(signal: AbortSignal) {
    const passive = { passive: true, signal };
    document.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape') this.restore();
        else if (
          [
            'ArrowUp',
            'ArrowDown',
            'ArrowLeft',
            'ArrowRight',
            'PageUp',
            'PageDown',
            'Home',
            'End',
            ' ',
            'Tab',
          ].includes(e.key)
        )
          this.manualNavigation();
      },
      { capture: true, signal },
    );
    window.addEventListener(
      'pointermove',
      (e) => {
        if (e.pointerType === 'touch') return;
        this.onPointer(e.clientX, e.clientY);
      },
      passive,
    );
    const manual = () => this.manualNavigation();
    for (const event of ['wheel', 'touchstart', 'touchmove'])
      window.addEventListener(event, manual, passive);
    window.addEventListener(
      'pointerdown',
      (e) => {
        // Page controls and scrollbar drags belong to the page. The dock keeps
        // its existing Pause freeze semantics; no event is cancelled.
        if (this.host && !e.composedPath().includes(this.host)) this.manualNavigation(false);
      },
      { passive: true, capture: true, signal },
    );
    document.documentElement.addEventListener(
      'pointerleave',
      () => this.clearFollowIntent(),
      passive,
    );
    window.addEventListener(
      'pointerout',
      (e) => {
        if (!e.relatedTarget) this.clearFollowIntent();
      },
      passive,
    );
    window.addEventListener(
      'blur',
      () => {
        this.blurred = true;
        this.clearFollowIntent();
      },
      { signal },
    );
    window.addEventListener(
      'focus',
      () => {
        this.blurred = false;
      },
      { signal },
    );
  }
  private watchPage(signal: AbortSignal) {
    const passive = { passive: true, signal };
    const resize = () => {
      this.resizeDirty = true;
      this.scheduleGeometry(true);
      this.invalidateScan();
    };
    window.addEventListener('resize', resize, passive);
    window.visualViewport?.addEventListener('resize', resize, passive);
    window.visualViewport?.addEventListener('scroll', () => this.scheduleGeometry(), passive);
    window.addEventListener(
      'scroll',
      (e) => {
        this.pageMotionPending = true;
        if (e.target instanceof Element && e.target !== document.scrollingElement && !this.paused) {
          const own = this.ownScroll;
          if (
            !own ||
            own.target !== e.target ||
            own.top !== e.target.scrollTop ||
            own.left !== e.target.scrollLeft
          )
            this.manualNavigation(false);
        }
        if (e.target instanceof Element) this.movedScrollers.add(e.target);
        this.scheduleGeometry();
        this.invalidateScan();
      },
      { passive: true, capture: true, signal },
    );
    window.addEventListener('pagehide', () => this.restore(), { signal });
    document.addEventListener(
      'load',
      (event) => {
        if (
          event.target instanceof HTMLImageElement &&
          this.fragments.some((record) => record.target.element === event.target)
        )
          this.scheduleGeometry(true);
      },
      { capture: true, signal },
    );
    document.addEventListener(
      'visibilitychange',
      () => {
        this.hidden = document.hidden;
        if (this.hidden) {
          if (!this.paused) this.spider?.interruptIdle();
          this.clearFollowIntent();
          this.suspendFrames();
        } else {
          this.scheduleGeometry(true);
          this.resumeFrames();
        }
      },
      { signal },
    );
    this.touchOnly.addEventListener(
      'change',
      () => {
        this.cancelCandidate();
        this.clearFollowIntent();
        this.updateHint();
        this.notify();
      },
      { signal },
    );
    this.reduced.addEventListener(
      'change',
      () => {
        this.clearFollowIntent();
        this.interruptHunt('scan');
        this.scheduleGeometry();
        this.notify();
        this.resumeFrames();
      },
      { signal },
    );
    this.observer = new MutationObserver((records) => this.onMutations(records));
    this.observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: [
        'contenteditable',
        'hidden',
        'aria-hidden',
        'aria-live',
        'inert',
        'popover',
        'data-cr4wler-ignore',
        'autocomplete',
        'id',
        'class',
        'role',
        'style',
        'open',
        'dir',
        'src',
        'srcset',
        'sizes',
        'type',
        'form',
      ],
    });
    this.resizeObserver = new ResizeObserver(() => this.scheduleGeometry(true));
    this.resizeObserver.observe(document.documentElement);
    if (document.body) this.resizeObserver.observe(document.body);
    document.fonts?.addEventListener(
      'loadingdone',
      () => {
        // A replacement font can change glyph advances without changing the line's bounds.
        for (const record of this.fragments) record.layoutDirty = true;
        this.scheduleGeometry(true);
      },
      { signal },
    );
  }
  pause() {
    if (!this.host) return this.status();
    this.paused = !this.paused;
    this.clearFollowIntent(true);
    if (this.pauseButton) this.pauseButton.textContent = this.paused ? copy.resume : copy.pause;
    this.updateActivity();
    if (this.paused) {
      this.suspendFrames();
      if (this.geometryDirty) this.requestFrame();
    } else this.resumeFrames();
    return this.notify();
  }
  restore() {
    const returnFocus = document.activeElement === this.host;
    this.clearFollowIntent();
    this.scanRevision++;
    this.suspendFrames();
    this.abort.abort();
    for (const record of this.fragments) this.unmaskMaterial(record);
    this.observer?.disconnect();
    this.observer = null;
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.highlight?.clear();
    this.selection?.clear();
    if ('highlights' in CSS) {
      CSS.highlights.delete(this.highlightName);
      CSS.highlights.delete(`${this.highlightName}-selection`);
    }
    this.highlight = this.selection = null;
    this.highlightStyle?.remove();
    this.highlightStyle = null;
    this.materialMaskStyle = null;
    this.host?.remove();
    this.host = null;
    this.pieces = null;
    this.overflow = null;
    this.spider = null;
    this.activity = this.pauseButton = this.tip = null;
    this.resizeDirty = false;
    this.boundsCache = new WeakMap();
    this.pageSurfaces.clear();
    this.targets = [];
    this.fragments = [];
    this.settling = null;
    this.enter({ phase: 'arrive' });
    this.paused = false;
    this.visibleCount = 0;
    this.geometryDirty = this.layoutDirty = false;
    this.movedScrollers.clear();
    const status = this.notify();
    if (returnFocus && this.focusReturn?.isConnected)
      this.focusReturn.focus({ preventScroll: true });
    this.focusReturn = null;
    return status;
  }
  private palette() {
    return this.surface === 'light' ? lightColors : darkColors;
  }
  private detectSurface(element: HTMLElement | null): 'light' | 'dark' {
    for (let current = element; current; current = current.parentElement) {
      const color = getComputedStyle(current).backgroundColor;
      const [red, green, blue, alpha = 1] = color.match(/[\d.]+/g)?.map(Number) ?? [];
      if (red === undefined || green === undefined || blue === undefined || alpha < 0.5) continue;
      return red * 0.2126 + green * 0.7152 + blue * 0.0722 > 135 ? 'light' : 'dark';
    }
    return 'light';
  }
  private resize() {
    const dpr = Math.min(devicePixelRatio, 2);
    this.spider?.resize(innerWidth, innerHeight, dpr);
    this.destination.x = clamp(this.destination.x, 70, Math.max(70, innerWidth - 70));
    this.destination.y = clamp(this.destination.y, 110, Math.max(110, innerHeight - 150));
  }
  private requestFrame() {
    if (!this.raf && !this.hidden && this.host) this.raf = requestAnimationFrame(this.frame);
  }
  private suspendFrames() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.cancelDiscovery();
  }
  private resumeFrames() {
    this.previous = performance.now();
    if (!this.paused || this.reduced.matches || this.geometryDirty) this.requestFrame();
  }
  private cancelDiscovery() {
    this.discovery.abort();
    this.discovery = new AbortController();
    this.scanning = false;
  }
  private targetFresh(target: Target) {
    if (this.boundsCache.get(target) !== this.boundsRevision) {
      const supported =
        target.material !== 'text'
          ? this.readUnmaskedMaterials(() => fresh(target))
          : fresh(target);
      if (supported) this.boundsCache.set(target, this.boundsRevision);
      return supported;
    }
    return valid(target) && inViewport(target);
  }
  private invalidateScan() {
    this.scanRevision++;
    this.targets = [];
    this.nextScan = Math.min(this.nextScan, this.time + 0.22);
  }
  private cancelCandidate() {
    this.selection?.clear();
    if (this.candidate) this.enter({ phase: 'scan' });
  }
  private interruptHunt(phase: 'scan' | 'recover') {
    this.hover = null;
    this.selection?.clear();
    this.finishSettling();
    // Preserve the committed mark, even if its grip has just left the viewport.
    if (this.current) {
      this.current.progress = this.current.settleProgress = 1;
      paint(this.current);
    }
    this.enter({ phase });
  }
  private release(record: Fragment) {
    if (this.settling === record) {
      this.settling = null;
      if (this.mode === 'settle') this.enter({ phase: 'scan' });
    }
    this.unmaskMaterial(record);
    if (record.target.material === 'text') this.highlight?.delete(record.target.range);
    record.el?.remove();
    record.el = null;
    const wasFull = this.limitReached;
    this.fragments = this.fragments.filter((f) => f !== record);
    if (wasFull) this.notify();
    if (!this.fragments.some((f) => f.target.node === record.target.node))
      this.pageSurfaces.unmask(record.target.node);
    if (!this.fragments.some((f) => f.target.element === record.target.element))
      this.resizeObserver?.unobserve(record.target.element);
    if (this.current === record) this.enter({ phase: 'scan' });
  }
  private bitmapPixels(except?: Fragment): number {
    return this.fragments.reduce((sum, record) => {
      const bitmap = record === except ? undefined : record.materialPaint?.bitmap;
      return sum + (bitmap ? bitmap.width * bitmap.height : 0);
    }, 0);
  }
  private unmaskMaterial(record: Fragment) {
    if (record.sourceMasked && record.target.element.getAttribute(this.maskAttribute) === 'owned')
      record.target.element.removeAttribute(this.maskAttribute);
    if (record.sourceMasked) this.pageSurfaces.unmask(record.target.node);
    record.sourceMasked = false;
  }
  /** Inspect author paint without our overriding filter. Only that owned rule
   * changes; text highlights stay active and source attributes/styles stay intact. */
  private readUnmaskedMaterials<T>(read: () => T): T {
    const style = this.materialMaskStyle;
    const filter = style?.getPropertyValue('filter');
    if (!style || !filter || !this.fragments.some((record) => record.sourceMasked)) return read();
    const priority = style.getPropertyPriority('filter');
    style.removeProperty('filter');
    try {
      return read();
    } finally {
      style.setProperty('filter', filter, priority);
    }
  }
  private maskMaterial(record: Fragment) {
    if (record.target.material === 'text') return;
    if (!record.materialPaint?.bitmap && record.target.material !== 'rule') {
      this.unmaskMaterial(record);
      return;
    }
    if (!record.sourceMasked) {
      record.target.element.setAttribute(this.maskAttribute, 'owned');
      record.sourceMasked = true;
      this.pageSurfaces.mask(record.target.node);
    }
  }
  private onMutations(records: MutationRecord[]) {
    if (!this.host?.isConnected) {
      this.restore();
      return;
    }
    const relevant = records.filter((r) => {
      if (r.target === this.highlightStyle || this.host?.contains(r.target)) return false;
      const element = r.target instanceof Element ? r.target : r.target.parentElement;
      if (!element?.closest('[data-cr4wler-ignore]')) return true;
      // Ignore opted-out control counters, but immediately notice an existing source
      // acquiring an ignore boundary or being removed from one.
      return (
        this.fragments.some((f) => !f.target.node.isConnected || element.contains(f.target.node)) ||
        !!(
          this.candidate &&
          (!this.candidate.node.isConnected || element.contains(this.candidate.node))
        )
      );
    });
    if (!relevant.length) return;
    for (const record of this.fragments) {
      const touched =
        !record.target.node.isConnected ||
        (record.target.material !== 'text' &&
          relevant.some((r) => record.target.element.contains(r.target))) ||
        relevant.some((r) =>
          r.type === 'characterData'
            ? r.target === record.target.node
            : r.type === 'attributes'
              ? (r.target as Element).contains(record.target.element)
              : Array.from(r.removedNodes).some(
                  (node) => node === record.target.node || node.contains(record.target.node),
                ),
        );
      if (!touched) continue;
      if (!valid(record.target)) this.release(record);
      else record.layoutDirty = true;
    }
    const candidate = this.candidate;
    if (
      candidate &&
      (!valid(candidate) ||
        relevant.some(
          ({ target }) =>
            target === candidate.node ||
            (target instanceof Element &&
              (target.contains(candidate.element) || candidate.element.contains(target))),
        ))
    )
      this.cancelCandidate();
    if (this.hover && !valid(this.hover.target)) this.hover = null;
    if (this.pointerActive) this.pointerDirty = true;
    this.invalidateScan();
    this.scheduleGeometry(true);
  }
  private scheduleGeometry(reflow = false) {
    this.geometryDirty = true;
    this.layoutDirty ||= reflow;
    this.boundsRevision++;
    if (this.pointerActive) this.pointerDirty = true;
    // One event-driven frame also keeps paused damage attached to the document.
    this.requestFrame();
  }
  private anchorTraits(
    element: HTMLElement,
    object = false,
  ): { clips: HTMLElement[]; liveScroll: boolean } {
    const clips: HTMLElement[] = [];
    let liveScroll = false;
    for (
      let current: HTMLElement | null = element;
      current && current !== document.documentElement;
      current = current.parentElement
    ) {
      const style = getComputedStyle(current);
      liveScroll ||= style.position === 'fixed' || style.position === 'sticky';
      if (
        current !== document.body &&
        (!object || current !== element) &&
        /auto|scroll|hidden|clip/.test(`${style.overflowX} ${style.overflowY}`)
      )
        clips.push(current);
    }
    return { clips, liveScroll };
  }
  private clipFor(record: Fragment, cache: Map<Element, DOMRect>): Clip {
    const clip: Clip = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    for (const ancestor of record.clips) {
      let rect = cache.get(ancestor);
      if (!rect) {
        rect = ancestor.getBoundingClientRect();
        cache.set(ancestor, rect);
      }
      clip.left = Math.max(clip.left, rect.left + ancestor.clientLeft);
      clip.top = Math.max(clip.top, rect.top + ancestor.clientTop);
      clip.right = Math.min(clip.right, rect.left + ancestor.clientLeft + ancestor.clientWidth);
      clip.bottom = Math.min(clip.bottom, rect.top + ancestor.clientTop + ancestor.clientHeight);
    }
    return clip;
  }
  private refreshGeometry() {
    this.readUnmaskedMaterials(() => this.readGeometry());
  }
  private readGeometry() {
    if (!this.pieces) return;
    const reflow = this.layoutDirty;
    this.layoutDirty = this.geometryDirty = false;
    const clipCache = new Map<Element, DOMRect>();
    const visible: Fragment[] = [];
    const rebuilds = new Set<Fragment>();
    const removed: Fragment[] = [];
    const unmount: Fragment[] = [];
    const scrollers = [...this.movedScrollers];
    for (const record of this.fragments) {
      if (
        !record.target.node.isConnected ||
        (record.target.material !== 'text' && !valid(record.target))
      ) {
        removed.push(record);
        continue;
      }
      const { source, target } = record;
      let rect = new DOMRect(source.x - scrollX, source.y - scrollY, source.width, source.height);
      const nearby =
        rect.bottom >= -MARGIN &&
        rect.top <= innerHeight + MARGIN &&
        rect.right >= -MARGIN &&
        rect.left <= innerWidth + MARGIN;
      const scrolled = scrollers.some((node) => node.contains(target.element));
      if (reflow || record.layoutDirty || record.liveScroll || nearby || scrolled) {
        rect = targetRect(target);
        if (
          target.material !== 'text' &&
          (!materialGeometry(target.element) || !materialExtent(rect, target.material === 'rule'))
        ) {
          removed.push(record);
          continue;
        }
        // A collapsed line has no dimensions to scale from. Keep the last
        // measurable anchor through hiding, offscreen reflow and reappearance.
        if (rect.width && rect.height) {
          if (rect.width !== source.width || rect.height !== source.height) {
            record.impact.x = (record.impact.x / source.width) * rect.width;
            record.impact.y = (record.impact.y / source.height) * rect.height;
            record.layoutDirty = true;
          }
          source.x = rect.x + scrollX;
          source.y = rect.y + scrollY;
          source.width = rect.width;
          source.height = rect.height;
        }
      }
      target.rect = rect;
      this.boundsCache.set(target, this.boundsRevision);
      if (reflow || record.layoutDirty)
        Object.assign(record, this.anchorTraits(target.element, target.material !== 'text'));
      record.clip = this.clipFor(record, clipCache);
      // A scroller hiding the source must hide its projection too, even if the scar extends out.
      const shown =
        rect.width > 0 &&
        rect.height > 0 &&
        rect.bottom > record.clip.top &&
        rect.top < record.clip.bottom &&
        rect.right > record.clip.left &&
        rect.left < record.clip.right;
      if (!shown) {
        record.layoutDirty ||= reflow;
        unmount.push(record);
        continue;
      }
      if (target.material === 'text' && (reflow || record.layoutDirty)) {
        const style = visibleTextStyle(target.element);
        if (!style) {
          record.layoutDirty = true;
          unmount.push(record);
          continue;
        }
        if (target.font !== style.font || target.letterSpacing !== style.letterSpacing) {
          target.font = style.font;
          target.letterSpacing = style.letterSpacing;
          record.layoutDirty = true;
        }
      }
      if (record.layoutDirty) {
        if (target.material !== 'text' && !record.materialPaint?.fallback)
          record.materialPaint = readMaterial(
            target,
            BITMAP_PIXEL_LIMIT - this.bitmapPixels(record),
            record.impact,
          );
        record.shards = layoutShards(record);
        rebuilds.add(record);
        record.layoutDirty = false;
      }
      visible.push(record);
    }
    // Complete all source and clip reads before touching projection DOM.
    if (this.candidate) {
      if (!this.candidateFresh()) this.cancelCandidate();
      else this.targetDestination(this.candidate);
    }
    for (const record of removed) this.release(record);
    for (const record of unmount) {
      record.el?.remove();
      record.el = null;
    }
    for (const record of rebuilds) rebuild(record);
    for (const record of visible) this.maskMaterial(record);
    this.movedScrollers.clear();
    this.visibleCount = visible.length;
    // Active impact and settling retain DOM projections; excess *visible* settled effects
    // retain their exact geometry on the shared canvas instead of being discarded.
    for (const active of [this.settling, this.current]) {
      if (!active) continue;
      const index = visible.indexOf(active);
      if (index > 0) {
        visible.splice(index, 1);
        visible.unshift(active);
      }
    }
    let ctx: CanvasRenderingContext2D | null = null;
    if (visible.length > DOM_LIMIT) {
      if (!this.overflow) {
        this.overflow = document.createElement('canvas');
        this.overflow.className = 'aftermath-overflow';
        this.overflow.setAttribute('aria-hidden', 'true');
        this.pieces.before(this.overflow);
      }
      const dpr = Math.min(devicePixelRatio, 2);
      const width = Math.round(innerWidth * dpr),
        height = Math.round(innerHeight * dpr);
      if (this.overflow.width !== width) this.overflow.width = width;
      if (this.overflow.height !== height) this.overflow.height = height;
      ctx = this.overflow.getContext('2d');
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx?.clearRect(0, 0, innerWidth, innerHeight);
    } else if (this.overflow) {
      this.overflow.remove();
      this.overflow = null;
    }
    visible.forEach((record, index) => {
      if (index < DOM_LIMIT) {
        if (!record.el) mount(record, this.pieces!);
        place(record);
      } else {
        record.el?.remove();
        record.el = null;
        if (ctx) draw(record, ctx);
      }
    });
    this.updateActivity();
  }
  /** A source point moves by the inverse document scroll in viewport coordinates. */
  private takeSurfaceDelta(): Point {
    const next = { x: scrollX, y: scrollY };
    const delta = { x: this.surfaceOffset.x - next.x, y: this.surfaceOffset.y - next.y };
    this.surfaceOffset = next;
    return delta;
  }
  private strikeGrip(record: Fragment) {
    return {
      point: gripPosition(record),
      progress: record.progress,
      color: record.target.color,
    };
  }
  /** A paused visit tracks the page without advancing the gait. Reduced motion
   * draws a single resting pose and needs no surface discovery. */
  private drawResting(spider: Spider) {
    const quiet = this.reduced.matches;
    const pose = spider.pose;
    if (!quiet && !pose) return;
    const record = this.current;
    const target = record?.target ?? this.candidate;
    const destination = quiet
      ? { x: innerWidth * 0.72, y: Math.min(140, innerHeight * 0.3) }
      : spider.position;
    spider.update(0, destination, {
      ...this.settings,
      reducedMotion: quiet,
      quality: this.quality.level,
      surface: this.surface,
      surfaceDelta: this.takeSurfaceDelta(),
      surfaces: quiet
        ? undefined
        : this.pageSurfaces.update(this.time, this.boundsRevision, spider, this.destination),
      grip: record ? this.strikeGrip(record) : this.mode === 'prepare' ? pose?.grip : undefined,
      selector:
        target && this.targetFresh(target) && pose?.selector
          ? {
              ...pose.selector,
              rect: target.rect,
              aim: record
                ? gripPosition(record)
                : 'contact' in this.hunt
                  ? this.hunt.contact
                  : undefined,
            }
          : undefined,
    });
    spider.render();
  }
  private async scan() {
    if (this.scanning || this.limitReached || this.reduced.matches || !this.highlight) return;
    this.scanning = true;
    const signal = this.discovery.signal;
    const revision = this.scanRevision;
    const list = await scanTargets(signal);
    if (signal.aborted || !this.host) return;
    this.scanning = false;
    if (revision !== this.scanRevision) {
      this.nextScan = Math.min(this.nextScan, this.time + 0.1);
      return;
    }
    this.targets = list;
    this.nextScan = this.time + (list.length ? 3.2 : 1.1);
  }
  private occupied(target: Target) {
    return this.fragments.some((record) => {
      if (record.target.material !== 'text' || target.material !== 'text') {
        return (
          record.target.element.contains(target.node) || target.element.contains(record.target.node)
        );
      }
      return (
        record.target.node === target.node &&
        record.target.range.startOffset < target.range.endOffset &&
        record.target.range.endOffset > target.range.startOffset
      );
    });
  }
  private choose() {
    this.nextChoice = this.time + huntProfiles[this.settings.personality].choice;
    if (this.following || this.limitReached || !this.highlight) return;
    const focus = this.spider?.position ?? this.destination;
    // Use cached scan geometry for ranking. Only a bounded shortlist is remeasured.
    const shortlist = this.targets
      .filter((t) => !this.occupied(t))
      .map((target) => ({
        target,
        score:
          Math.hypot(target.rect.x + target.rect.width / 2 - focus.x, target.rect.y - focus.y) +
          Math.random() * 160,
      }))
      .sort((a, b) => a.score - b.score)
      .slice(0, 16);
    for (const { target } of shortlist) {
      if (!this.targetFresh(target)) continue;
      this.selectCandidate(target, 'autonomous');
      return;
    }
    this.nextScan = Math.min(this.nextScan, this.time + 0.3);
  }
  private targetDestination(target: Target) {
    const centerX = target.rect.x + target.rect.width / 2;
    const right = centerX < innerWidth * 0.55;
    const compact = this.settings.personality === 'feral';
    const orb = this.settings.personality === 'dreamy';
    this.destination = {
      x: clamp(
        centerX + (right ? 1 : -1) * (compact ? 62 : orb ? 84 : 96),
        75,
        Math.max(75, innerWidth - 75),
      ),
      y: clamp(
        target.rect.y - (compact ? 46 : orb ? 65 : 75),
        105,
        Math.max(105, innerHeight - 145),
      ),
    };
  }
  /** Only an automatic hunt may narrow its selection before the visible lock. */
  private lockCandidate(hunt: Approach, body: Point) {
    const target =
      hunt.source === 'hover'
        ? hunt.target
        : focusText(hunt.target, this.settings.personality, body.x);
    this.enter({
      ...hunt,
      phase: 'lock',
      target,
      contact: this.contactFor(target),
      bounds: DOMRect.fromRect(target.rect),
    });
    this.showSelection(target);
  }
  private contactFor(target: Target): Point {
    const body = this.spider?.position ?? this.destination;
    const contact = {
      x: clamp(body.x, target.rect.left, target.rect.right),
      y: clamp(body.y, target.rect.top, target.rect.bottom),
    };
    if (target.material === 'panel') {
      if (body.y <= target.rect.top || body.y >= target.rect.bottom)
        contact.x = clamp(body.x, target.rect.left + 20, target.rect.right - 20);
      else contact.y = clamp(body.y, target.rect.top + 20, target.rect.bottom - 20);
    }
    return contact;
  }
  private strike(target: Target, contact: Point) {
    if (this.limitReached || !this.highlight || this.occupied(target) || !fresh(target)) {
      this.cancelCandidate();
      return;
    }
    const profile = huntProfiles[this.settings.personality];
    const id = this.nextId++;
    const body = this.spider?.position ?? this.destination;
    const distance = Math.max(1, Math.hypot(body.x - contact.x, body.y - contact.y));
    const record: Fragment = {
      id,
      target,
      effect: profile.effects[(id - 1) % profile.effects.length]!,
      settleProgress: 0,
      sourceMasked: false,
      personality: this.settings.personality,
      impact: {
        x: contact.x - target.rect.x,
        y: contact.y - target.rect.y,
        dx: (body.x - contact.x) / distance,
        dy: (body.y - contact.y) / distance,
      },
      shards: [],
      progress: 0,
      el: null,
      clip: { left: 0, top: 0, right: innerWidth, bottom: innerHeight },
      source: new DOMRect(
        target.rect.x + scrollX,
        target.rect.y + scrollY,
        target.rect.width,
        target.rect.height,
      ),
      intensity: this.settings.intensity,
      shardLimit: ([16, 10, 6] as const)[this.quality.level],
      layoutDirty: true,
      clips: [],
      liveScroll: false,
    };
    this.fragments.push(record);
    if (this.hover?.target === target) this.hover = null;
    this.selection?.clear();
    this.enter({ phase: 'strike', record });
    if (target.material === 'text') {
      this.highlight.add(target.range);
      this.pageSurfaces.mask(target.node);
    }
    this.resizeObserver?.observe(target.element);
    if (this.limitReached) this.notify();
    // Commit mask and initial projection atomically before the next paint.
    this.refreshGeometry();
  }
  private get following() {
    return this.settings.followMouse && !this.touchOnly.matches;
  }
  private followAvailable() {
    return this.following && !this.paused && !this.hidden && !this.blurred && !this.reduced.matches;
  }
  private get edgeDirection() {
    return this.edge?.direction ?? 0;
  }
  private get edgeVelocity() {
    return this.edge?.velocity ?? 0;
  }
  private clearFollowIntent(preserveCandidate = false) {
    this.pointerActive = this.pointerDirty = this.pointerMoved = false;
    this.hover = null;
    this.pointerAt = this.pointerSpeed = 0;
    this.pointerSafe = false;
    this.ownScroll = null;
    this.edgeRest = this.edge = null;
    if (!preserveCandidate && 'source' in this.hunt && this.hunt.source === 'hover')
      this.cancelCandidate();
    if (!this.candidate) this.selection?.clear();
    this.updateActivity();
  }
  private manualNavigation(explicit = true) {
    this.idleInputUntil = this.time + 3.5;
    if (!this.paused) this.spider?.interruptIdle();
    this.clearFollowIntent();
    this.cancelCandidate();
    this.manualUntil = Math.max(this.manualUntil, performance.now() + (explicit ? 850 : 0));
    this.manualAnchor = { ...this.pointer };
    this.updateActivity();
  }
  private edgeZone(rect?: DOMRect | null) {
    const top = Math.max(0, rect?.top ?? 0);
    const bottom = Math.min(innerHeight, rect?.bottom ?? innerHeight);
    const zone = Math.min(84, Math.max(24, (bottom - top) * 0.1));
    if (this.pointer.y < top + zone)
      return { direction: -1, proximity: 1 - (this.pointer.y - top) / zone };
    if (this.pointer.y > bottom - zone)
      return { direction: 1, proximity: 1 - (bottom - this.pointer.y) / zone };
    return { direction: 0, proximity: 0 };
  }
  private onPointer(x: number, y: number) {
    this.pointer = { x, y };
    this.pointerSurfaceOffset = { x: scrollX, y: scrollY };
    // Classify cumulative movement once, independently of following/manual
    // intent. Tremor keeps raw head attention without restarting quiet idle.
    const meaningful =
      !this.pointerInputAnchor ||
      Math.hypot(x - this.pointerInputAnchor.x, y - this.pointerInputAnchor.y) >= 3;
    if (meaningful) {
      this.pointerInputAnchor = { x, y };
      this.idleInputUntil = this.time + 3.5;
      if (!this.paused) this.spider?.interruptIdle();
    }
    if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) {
      this.clearFollowIntent();
      return;
    }
    if (!this.followAvailable()) return;
    const now = performance.now();
    if (
      now < this.manualUntil ||
      (this.manualAnchor && Math.hypot(x - this.manualAnchor.x, y - this.manualAnchor.y) < 12)
    )
      return;
    this.manualAnchor = null;
    // A cumulative 3px deadband prevents boundary tremor from restarting a hunt,
    // a speed burst or rearming cleared intent. Head attention sees raw position.
    if (!meaningful) {
      if (this.pointerActive) this.pointerDirty = true;
      return;
    }
    const distance = Math.hypot(x - this.pointerIntent.x, y - this.pointerIntent.y);
    this.pointerSpeed = this.pointerActive
      ? this.pointerSpeed * 0.45 +
        Math.min(2000, distance / Math.max(0.016, (now - this.pointerAt) / 1000)) * 0.55
      : 0;
    this.pointerAt = now;
    this.pointerIntent = { x, y };
    this.pointerActive = this.pointerDirty = this.pointerMoved = true;
  }
  private updateEdgeIntent(freshPointer: boolean, hit: HTMLElement | null) {
    let scrolling: Element | null = document.scrollingElement;
    if (hit) {
      // The nearest scrollable ancestor owns the whole visit, including its
      // boundary. Never spill a nested edge into document navigation.
      let depth = 0;
      let el: HTMLElement | null = hit;
      for (; el && el !== document.body && depth++ < 32; el = el.parentElement) {
        if (el.scrollHeight <= el.clientHeight + 1) continue;
        if (/auto|scroll/.test(getComputedStyle(el).overflowY)) {
          scrolling = el;
          break;
        }
      }
      // An exhausted local walk cannot certify document ownership. Stop rather
      // than scrolling past an uninspected ancestor's navigation boundary.
      if (el && el !== document.body && scrolling === document.scrollingElement) scrolling = null;
    }
    const rect =
      scrolling === document.scrollingElement ? null : scrolling?.getBoundingClientRect();
    const { direction, proximity } = this.edgeZone(rect);
    if (!direction) this.edgeRest = null;
    if (!hit || !scrolling || !direction || this.current || this.settling) {
      this.edge = null;
      return;
    }
    if (this.edgeRest) {
      if (
        !freshPointer ||
        Math.hypot(this.pointer.x - this.edgeRest.x, this.pointer.y - this.edgeRest.y) < 16
      )
        return;
      this.edgeRest = null;
    }
    if (this.edge?.direction !== direction || this.edge.scroller !== scrolling) {
      if (!freshPointer) {
        this.edge = null;
        return;
      }
      this.edge = {
        scroller: scrolling,
        direction,
        proximity,
        since: performance.now(),
        started: 0,
        distance: 0,
        velocity: 0,
      };
    }
    this.edge.proximity = clamp(proximity, 0, 1);
  }
  private scrollEdge(dt: number) {
    const edge = this.edge;
    if (!edge) return;
    const now = performance.now();
    if (now - this.pointerAt > 3000) return this.clearFollowIntent();
    const { scroller, direction } = edge;
    if (!scroller.isConnected || this.current || this.settling || !this.followAvailable()) {
      this.edge = null;
      return;
    }
    if (this.mode === 'recover') {
      edge.velocity = 0;
      return;
    }
    if (now - edge.since < 240) return;
    edge.started ||= now;
    const room =
      direction < 0
        ? scroller.scrollTop
        : scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop;
    // Leave the edge or move at least 16px before starting another bounded visit.
    if (room < 1 || now - edge.started >= 6000 || edge.distance >= 1800) {
      this.edge = null;
      this.edgeRest = this.pointer;
      return;
    }
    const desired = direction * 440 * edge.proximity ** 2;
    edge.velocity += (desired - edge.velocity) * (1 - Math.exp(-dt * 7));
    const distance = direction * Math.min(Math.abs(edge.velocity * dt), room, 1800 - edge.distance);
    const before = scroller.scrollTop;
    scroller.scrollBy({ top: distance, left: 0, behavior: 'instant' });
    this.ownScroll = { target: scroller, top: scroller.scrollTop, left: scroller.scrollLeft };
    edge.distance += Math.abs(scroller.scrollTop - before);
    if (scroller.scrollTop !== before) {
      this.scheduleGeometry();
      this.pointerDirty = true;
    }
  }
  private showSelection(target: Target | null) {
    if (!this.selection) return;
    const range = target?.material === 'text' ? target.range : null;
    if (range ? this.selection.has(range) : !this.selection.size) return;
    this.selection.clear();
    if (range) this.selection.add(range);
  }
  private selectCandidate(target: Target, source: Approach['source']) {
    this.enter({ phase: 'notice', target, source, age: 0 });
    this.surface = this.detectSurface(target.element);
    this.targetDestination(target);
    this.showSelection(target);
  }
  private updateHover() {
    if (!this.pointerActive || !this.followAvailable()) return;
    const profile = huntProfiles[this.settings.personality];
    if (this.pointerDirty) {
      this.pointerDirty = false;
      const freshPointer = this.pointerMoved;
      this.pointerMoved = false;
      const hit = document.elementFromPoint(this.pointer.x, this.pointer.y);
      // Our dock is a control surface. Moving onto Pause must not abandon the
      // hunt before the button can freeze its clock.
      if (hit === this.host) {
        this.edge = null;
        return;
      }
      const safe = hit instanceof HTMLElement && materialEligible(hit);
      this.pointerSafe = safe;
      this.updateEdgeIntent(freshPointer, safe ? hit : null);
      // Resolve the exact hit before checking occupancy: destroyed text must not
      // redirect attention to another nearby, still-available range.
      const hitTarget =
        safe && !this.edgeDirection
          ? targetAtPoint(this.pointerIntent.x, this.pointerIntent.y, this.settings.personality)
          : null;
      const resolved = hitTarget && !this.occupied(hitTarget) ? hitTarget : null;
      const previous = this.hover;
      if (!resolved) {
        this.hover = null;
        this.cancelCandidate();
      } else if (!previous || !sameTarget(previous.target, resolved)) {
        this.cancelCandidate();
        this.hover = { target: resolved, at: performance.now(), anchor: this.pointerIntent };
      } else {
        // The hit already measured this range. Reuse the measurement, not a second layout read.
        previous.target.rect = resolved.rect;
        if (
          !this.candidate &&
          Math.hypot(
            this.pointerIntent.x - previous.anchor.x,
            this.pointerIntent.y - previous.anchor.y,
          ) > 8
        ) {
          previous.at = performance.now();
          previous.anchor = this.pointerIntent;
        }
      }
      this.showSelection(this.current ? null : (this.hover?.target ?? null));
    }
    const intent = this.hover;
    if (
      !intent ||
      this.current ||
      this.mode === 'recover' ||
      this.limitReached ||
      !this.highlight ||
      this.candidate === intent.target ||
      this.occupied(intent.target)
    )
      return;
    if (
      performance.now() - intent.at < profile.hoverDwell * 1000 ||
      performance.now() - this.hoverCommittedAt < profile.retarget * 1000
    )
      return;
    if (!this.targetFresh(intent.target)) {
      this.hover = null;
      return;
    }
    this.hoverCommittedAt = performance.now();
    this.selectCandidate(intent.target, 'hover');
  }
  private activityText() {
    const count = this.fragments.length;
    const bites = `${count} ${count === 1 ? 'bite' : 'bites'} ·`;
    if (this.limitReached) return `${bites} ${dockCopy.limit}`;
    if (this.paused) return `${bites} ${dockCopy.paused}`;
    if (this.reduced.matches) return dockCopy.quiet;
    if (!this.highlight) return dockCopy.unavailable;
    if (this.edgeVelocity) return dockCopy.edge;
    const phase = this.mode === 'aftermath' ? 'scan' : this.mode;
    if (phase !== 'scan') return this.activityVoice(phase, this.settings.personality);
    if (this.following) return `${bites} ${dockCopy.following}`;
    return this.activityVoice('scan', this.settings.personality);
  }
  private updateActivity() {
    if (!this.host || !this.activity) return;
    const { personality } = this.settings;
    const { dataset } = this.host;
    const phase = this.phase;
    if (dataset.phase !== phase) dataset.phase = phase;
    if (dataset.personality !== personality) dataset.personality = personality;
    const count = String(this.fragments.length);
    if (dataset.fragments !== count) dataset.fragments = count;
    const name = personality.charAt(0).toUpperCase() + personality.slice(1);
    const message = `${spiderTypes[personality].cue} ${name} · ${this.activityText()}`;
    if (this.activity.textContent !== message) this.activity.textContent = message;
  }
  /** At most nine local hit tests per navigation frame; no document scan. */
  private recoveryLanding(anchor: Point): Point {
    const margin =
      this.spider?.recoveryMargin ?? Math.min(110, innerWidth * 0.25, innerHeight * 0.25);
    const bounded = (p: Point) => ({
      x: clamp(p.x, margin, innerWidth - margin),
      y: clamp(p.y, margin, Math.max(margin, innerHeight - margin - 45)),
    });
    const preferred = bounded(anchor);
    for (const [x, y] of [
      [0, 0],
      [-90, 0],
      [90, 0],
      [0, -90],
      [0, 90],
      [-90, -90],
      [90, -90],
      [-90, 90],
      [90, 90],
    ]) {
      const p = bounded({ x: preferred.x + x!, y: preferred.y + y! });
      const hit = document.elementFromPoint(p.x, p.y);
      if (
        !hit ||
        (hit !== this.host &&
          !hit.closest(
            'input,textarea,select,button,a,[contenteditable],[data-cr4wler-ignore],[data-cr4wler-root]',
          ))
      )
        return p;
    }
    return preferred;
  }
  private beginRecovery(delta: Point) {
    if (!this.spider || this.spider.recovering || this.mode === 'recover') return;
    this.interruptHunt('recover');
    this.invalidateScan();
    this.nextChoice = this.time + 0.12;
    const p = this.spider.position;
    this.destination = this.recoveryLanding({ x: p.x, y: p.y + Math.sign(delta.y) * 90 });
    this.spider.recover(this.destination, this.paused || this.reduced.matches);
  }
  private candidateFresh() {
    if (!this.candidate || !this.targetFresh(this.candidate)) return false;
    if (!('bounds' in this.hunt)) return true;
    const a = this.hunt.bounds,
      b = this.hunt.target.rect;
    // Moving/reflowing a locked footprint requires a new investigation.
    return (
      Math.max(
        Math.abs(a.x - b.x),
        Math.abs(a.y - b.y),
        Math.abs(a.width - b.width),
        Math.abs(a.height - b.height),
      ) <= 0.5
    );
  }
  private approach(hunt: Approach, spider: Spider, dt: number): Aim {
    if (!this.candidateFresh()) {
      this.cancelCandidate();
      return {};
    }
    this.targetDestination(hunt.target);
    const profile = huntProfiles[this.settings.personality];
    const body = spider.position;
    hunt.age += dt;
    switch (hunt.phase) {
      case 'notice':
        if (this.phaseTime >= profile.notice) this.enter({ ...hunt, phase: 'investigate' });
        break;
      case 'investigate': {
        if (spider.recovering || hunt.age <= profile.approachMin) break;
        const feral = this.settings.personality === 'feral';
        const reach = hunt.age > profile.approachMax ? (feral ? 48 : 105) : feral ? 26 : 55;
        if (Math.hypot(body.x - this.destination.x, body.y - this.destination.y) < reach)
          this.lockCandidate(hunt, body);
        break;
      }
      case 'lock':
        if (this.phaseTime >= profile.lock) this.enter({ ...hunt, phase: 'prepare' });
        break;
      case 'prepare':
        if (this.phaseTime >= profile.anticipation) {
          this.strike(hunt.target, hunt.contact);
          return {};
        }
        break;
      default:
        hunt satisfies never;
    }
    const next = this.hunt;
    const colors = this.palette();
    const color = colors[(this.nextId - 1) % colors.length]!;
    if (!('contact' in next))
      return {
        selector: {
          rect: hunt.target.rect,
          phase: 'scan',
          progress: Math.min(hunt.age / profile.approachMin, 1),
          color,
        },
      };
    const { phase, contact, target } = next;
    const duration = phase === 'lock' ? profile.lock : profile.anticipation;
    return {
      selector: {
        rect: target.rect,
        phase,
        progress: Math.min(this.phaseTime / duration, 1),
        aim: contact,
        color,
      },
      grip:
        phase === 'prepare'
          ? {
              point: {
                x: contact.x + (body.x - contact.x) * 0.16,
                y: contact.y + (body.y - contact.y) * 0.16,
              },
              progress: 0,
              color,
            }
          : undefined,
    };
  }
  private finishSettling() {
    if (!this.settling) return;
    this.settling.settleProgress = 1;
    paint(this.settling);
    this.settling = null;
  }
  private navigate(spider: Spider, dt: number) {
    const externalDelta = this.takeSurfaceDelta();
    const pageMoving = this.pageMotionPending;
    this.pageMotionPending = false;
    // All movement observed before our own bounded edge step is external intent.
    // Programmatic scroll, scrollbar drags and browser navigation yield just like wheel/touch.
    if (
      (externalDelta.x || externalDelta.y) &&
      !(
        this.pointerActive &&
        this.pointerMoved &&
        this.pointerSurfaceOffset.x === scrollX &&
        this.pointerSurfaceOffset.y === scrollY
      )
    )
      this.manualNavigation(false);
    const scrolling = !!this.edgeVelocity;
    this.updateHover();
    this.scrollEdge(dt);
    if (scrolling !== !!this.edgeVelocity) this.updateActivity();
    const ownDelta = this.takeSurfaceDelta();
    const surfaceDelta = { x: externalDelta.x + ownDelta.x, y: externalDelta.y + ownDelta.y };
    if (this.geometryDirty) this.refreshGeometry();
    const surfaces = this.pageSurfaces.update(
      this.time,
      this.boundsRevision,
      spider,
      this.destination,
    );
    if (
      spider.needsRecovery(surfaceDelta, surfaces) ||
      (!spider.recovering && this.current && !this.targetFresh(this.current.target))
    )
      this.beginRecovery(surfaceDelta);
    if (
      this.mode === 'recover' &&
      spider.recovering &&
      (pageMoving || surfaceDelta.x || surfaceDelta.y)
    ) {
      const landing = spider.recoveryLanding ?? this.destination;
      // Scroll changes the intention, never the route clock. Nested motion keeps
      // the same viewport landing and only rechecks its local obstruction.
      this.destination = this.recoveryLanding({
        x: landing.x + surfaceDelta.x * 0.18,
        y: landing.y + surfaceDelta.y * 0.18,
      });
      spider.retargetRecovery(this.destination);
    }
    if (this.mode === 'recover' && !spider.recovering) {
      this.enter({ phase: 'scan' });
      this.nextScan = this.time;
      this.updateHover();
    }
    return { surfaceDelta, pageMoving };
  }

  private advanceHunt(spider: Spider, dt: number, elapsed: number, pointerAge: number): Aim {
    const profile = huntProfiles[this.settings.personality];
    if (
      (this.mode === 'arrive' && this.phaseTime > profile.arrive) ||
      (this.mode === 'aftermath' && this.phaseTime > profile.rest)
    )
      this.enter({ phase: 'scan' });
    if (this.mode === 'scan' && !this.limitReached) {
      if (this.following) {
        // Let the silk arrival finish before freezing a resting destination.
        if (!this.hover && spider.settled) this.destination = spider.position;
      } else if (this.phaseTime > profile.choice && this.time >= this.nextChoice) this.choose();
    }
    const aim: Aim = 'target' in this.hunt ? this.approach(this.hunt, spider, dt) : {};
    // The last bite can settle while the spider investigates a new word.
    if (this.settling) {
      const record = this.settling;
      record.settleProgress = this.targetFresh(record.target)
        ? Math.min(1, record.settleProgress + elapsed / huntProfiles[record.personality].settle)
        : 1;
      paint(record);
      if (!this.candidate && !this.current) {
        aim.selector = {
          rect: record.target.rect,
          progress: record.settleProgress,
          phase: 'settle',
          aim: {
            x: record.target.rect.x + record.impact.x,
            y: record.target.rect.y + record.impact.y,
          },
          color: record.target.color,
        };
      }
      if (record.settleProgress === 1) {
        this.settling = null;
        if (this.mode === 'settle') this.enter({ phase: 'aftermath' });
      }
    }
    if (this.current) {
      const record = this.current;
      this.targetDestination(record.target);
      record.progress = Math.min(1, this.phaseTime / huntProfiles[record.personality].strike);
      place(record);
      if (record.progress < 1) {
        const grip = this.strikeGrip(record);
        return {
          grip,
          selector: {
            rect: record.target.rect,
            progress: record.progress,
            phase: 'strike',
            aim: grip.point,
            color: record.target.color,
          },
        };
      }
      this.finishSettling();
      this.settling = record;
      this.enter({ phase: 'settle' });
      this.updateHover();
    } else if (this.mode === 'recover' || this.candidate) return aim;
    // A completed strike may have handed off to a waiting hover.
    const next =
      this.candidate ??
      (this.hover && !this.occupied(this.hover.target) ? this.hover.target : null);
    if (next)
      aim.selector = { rect: next.rect, progress: 0, phase: 'scan', color: this.palette()[0] };
    if (
      this.pointerActive &&
      this.pointerSafe &&
      (this.hover || this.edgeDirection) &&
      this.followAvailable() &&
      !this.settling &&
      this.mode !== 'arrive' &&
      pointerAge < 900
    ) {
      if (this.hover) this.targetDestination(this.hover.target);
      else
        this.destination = {
          x: clamp(this.pointerIntent.x - 65, 200, Math.max(200, innerWidth - 200)),
          y: clamp(this.pointerIntent.y - 65, 200, Math.max(200, innerHeight - 200)),
        };
    }
    return aim;
  }

  private frame = (now: number) => {
    this.raf = 0;
    if (!this.host || !this.spider || this.hidden) return;
    const resting = this.paused || this.reduced.matches;
    if (!resting && this.time >= this.nextBoundsCheck) {
      this.nextBoundsCheck = this.time + 0.15;
      this.boundsRevision++;
      // Owned material snapshots also need the CSS-animation safety fallback.
      if (this.fragments.some((record) => record.sourceMasked)) this.geometryDirty = true;
      if (this.pointerActive) this.pointerDirty = true;
    }
    if (this.resizeDirty) {
      this.resizeDirty = false;
      this.resize();
    }
    if (this.geometryDirty) this.refreshGeometry();
    if (!this.host.isConnected) {
      this.restore();
      return;
    }
    if (resting) return this.drawResting(this.spider);
    const elapsed = Math.max(0, (now - this.previous) / 1000);
    const dt = Math.min(elapsed, 0.033);
    this.quality.sample(elapsed * 1000);
    this.previous = now;
    this.time += dt;
    // A committed strike takes 180–420 ms of foreground time, even on a slow
    // frame. Cap physical motion and preparation to avoid skipping the pose.
    this.phaseTime += this.current ? elapsed : dt;
    if (!this.limitReached && !this.following && this.time >= this.nextScan && !this.scanning)
      void this.scan();
    const { surfaceDelta, pageMoving } = this.navigate(this.spider, dt);
    const pointerAge = Math.max(0, performance.now() - this.pointerAt);
    const { selector, grip } = this.advanceHunt(this.spider, dt, elapsed, pointerAge);
    const attention =
      this.pointerActive && (this.hover || pointerAge < 900) ? this.pointer : undefined;
    this.spider.update(dt, this.destination, {
      ...this.settings,
      reducedMotion: false,
      quality: this.quality.level,
      descending: this.mode === 'arrive',
      grip,
      selector,
      surface: this.surface,
      attention,
      pursuitSpeed:
        attention && !this.current ? this.pointerSpeed * Math.exp(-pointerAge / 240) : undefined,
      idle:
        this.mode === 'scan' &&
        !this.hover &&
        // A stationary pointer is presence, not unresolved hunting intent.
        // Real movement restarts idleInputUntil; active edge travel still wins.
        !this.edgeDirection &&
        this.time >= this.idleInputUntil &&
        !this.blurred &&
        performance.now() >= this.manualUntil,
      surfaces: this.pageSurfaces.current,
      surfaceDelta,
      pageMoving,
    });
    this.spider.render();
    this.requestFrame();
  };
}
