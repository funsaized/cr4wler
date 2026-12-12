import type { Personality } from './types';
import { materialGeometry, materialExtent } from './paint-geometry';

// Only text owns a range. Images, panels and rules are anchored to the element itself.
interface Anchor {
  element: HTMLElement;
  rect: DOMRect;
  color: string;
}
export interface TextTarget extends Anchor {
  material: 'text';
  node: Text;
  range: Range;
  text: string;
  font: string;
  letterSpacing: string;
}
export interface ObjectTarget extends Anchor {
  material: 'image' | 'panel' | 'rule';
  node: HTMLElement;
  signature: string;
}
export type Target = TextTarget | ObjectTarget;

const sensitive =
  /(?:password|payment|checkout|credit.?card|billing|signin|sign-in|log-in|login|auth|captcha|account|private|secret|token)/i;
export function eligible(element: HTMLElement): boolean {
  return !element.closest('button') && materialEligible(element);
}
// A foot may stand on controls that are never eligible for a bite.
export const ignoredSurfaces =
  'form,input,textarea,select,iframe,canvas,video,audio,svg,dialog,[popover],[contenteditable]:not([contenteditable="false"]),[aria-hidden="true"],[hidden],[inert],[data-cr4wler-ignore]';
// Live regions can announce changes even without an explicit aria-live attribute.
const materialExcluded = [
  ignoredSurfaces,
  'option,fieldset,label,output,script,style,noscript,math,[aria-live]',
  ...[
    'textbox',
    'button',
    'dialog',
    'alertdialog',
    'combobox',
    'menu',
    'alert',
    'status',
    'log',
    'marquee',
    'timer',
  ].map((role) => `[role~="${role}" i]`),
].join(',');
/** Plain type=button outside forms is visual material; submitters/editors stay protected. */
export function materialEligible(element: HTMLElement): boolean {
  if (element.closest(materialExcluded) || element.getRootNode() !== document) return false;
  const button = element.closest('button');
  if (
    button &&
    (button.getAttribute('type') !== 'button' ||
      button.hasAttribute('form') ||
      sensitive.test(
        `${button.getAttribute('aria-label') ?? ''} ${button.getAttribute('name') ?? ''} ${button.title}`,
      ))
  )
    return false;
  for (let ancestor: HTMLElement | null = element; ancestor; ancestor = ancestor.parentElement) {
    if (
      sensitive.test(
        `${ancestor.id} ${ancestor.className} ${ancestor.getAttribute('autocomplete') ?? ''}`,
      )
    )
      return false;
  }
  return true;
}
function signature(element: HTMLElement): string {
  return element instanceof HTMLImageElement
    ? `${element.currentSrc}|${element.naturalWidth}|${element.naturalHeight}|${element.getAttribute('src')}|${element.getAttribute('srcset')}|${element.getAttribute('sizes')}`
    : (element.textContent ?? '');
}
/** Bound the entire panel inspection, including rejected/sensitive descendants. */
function plainPanel(element: HTMLElement): boolean {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let node: Node | null,
    visited = 0,
    characters = 0,
    label = '';
  while ((node = walker.nextNode())) {
    if (++visited > 24) return false;
    if (node instanceof Text) {
      characters += node.length;
      if (characters > 160) return false;
      label += node.data;
    } else if (
      node instanceof HTMLElement &&
      (!materialEligible(node) || node.matches('button,a,img,svg,canvas,video,[contenteditable]'))
    )
      return false;
    else if (!(node instanceof HTMLElement)) return false;
  }
  return !(element instanceof HTMLButtonElement && sensitive.test(label.replace(/\s+/g, '-')));
}
export function sameTarget(a: Target, b: Target): boolean {
  if (a.node !== b.node || a.element !== b.element || a.material !== b.material) return false;
  if (a.material === 'text' && b.material === 'text')
    return (
      a.range.startOffset === b.range.startOffset &&
      a.range.endOffset === b.range.endOffset &&
      a.text === b.text
    );
  return valid(a);
}
export function targetRect(target: Target): DOMRect {
  return target.material !== 'text'
    ? target.element.getBoundingClientRect()
    : target.range.getBoundingClientRect();
}
/** No layout reads: safe to use when a SPA edits or recycles an anchor. */
export function valid(target: Target): boolean {
  if (target.material !== 'text') {
    return (
      target.element.isConnected &&
      target.node === target.element &&
      materialEligible(target.element) &&
      (target.material !== 'panel' || plainPanel(target.element)) &&
      signature(target.element) === target.signature
    );
  }
  return (
    target.node.isConnected &&
    target.node.parentElement === target.element &&
    target.range.startContainer === target.node &&
    target.range.endContainer === target.node &&
    eligible(target.element) &&
    target.range.toString() === target.text
  );
}
export function inViewport({ rect: r, material }: Target): boolean {
  return (
    r.width > (material === 'text' ? 0 : 12) &&
    r.height > (material === 'rule' ? 0 : 5) &&
    r.top >= 6 &&
    r.bottom <= innerHeight - 6 &&
    r.left >= 0 &&
    r.right <= innerWidth
  );
}
/** An ancestor can be transparent even when the text itself has opacity 1. */
export function visibleTextStyle(element: HTMLElement) {
  const style = getComputedStyle(element);
  if (style.visibility !== 'visible' || /^rgba\(.*, 0\)$| \/ 0\)$/.test(style.color)) return null;
  // display:contents has no box of its own. Check opacity on the containing box.
  let boxStyle = style;
  while (boxStyle.display === 'contents' && element.parentElement) {
    element = element.parentElement;
    boxStyle = getComputedStyle(element);
  }
  return element.checkVisibility({ checkOpacity: true }) ? style : null;
}
export function fresh(target: Target): boolean {
  if (!valid(target)) return false;
  target.rect = targetRect(target);
  return (
    inViewport(target) &&
    (target.material === 'text'
      ? !!visibleTextStyle(target.element)
      : materialGeometry(target.element) && materialExtent(target.rect, target.material === 'rule'))
  );
}

/** One small object, with conservative fallback for complex page surfaces. */
function targetFromElement(element: HTMLElement, hover = false): Target | null {
  const material: ObjectTarget['material'] | null =
    element instanceof HTMLImageElement
      ? 'image'
      : element.matches('hr,[role="separator"]')
        ? 'rule'
        : element.matches('button[type="button"],article,.card,[role="article"]')
          ? 'panel'
          : null;
  if (!material || !materialEligible(element)) return null;
  if (material === 'panel' && !plainPanel(element)) return null;
  const rect = element.getBoundingClientRect();
  if (
    rect.width < 12 ||
    rect.height < 1 ||
    rect.left < 0 ||
    rect.right > innerWidth ||
    rect.top < (hover ? 6 : 45) ||
    rect.bottom > innerHeight - (hover ? 6 : 95) ||
    !materialExtent(rect, material === 'rule')
  )
    return null;
  const style = getComputedStyle(element);
  if (!materialGeometry(element, (node) => (node === element ? style : getComputedStyle(node))))
    return null;
  const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
  if (hit && !element.contains(hit)) return null;
  return {
    element,
    node: element,
    material,
    signature: signature(element),
    rect,
    color: style.color,
  };
}

const biteSize: Record<Personality, number> = { curious: 16, dreamy: 20, feral: 30 };
const words = new Intl.Segmenter(undefined, { granularity: 'word' });
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
export function letters(text: string) {
  return Array.from(graphemes.segment(text), (part) => part.segment);
}

// Grow around the chosen character, stopping at either end of the word or
// phrase. Work is bounded by the bite size even for a paragraph-long token.
function biteRange(node: Text, from: number, to: number, at: number, budget: number): Range {
  const range = new Range();
  if (to - from > budget) {
    const units = graphemes.segment(node.data);
    let start = units.containing(at)?.index ?? at,
      end = start;
    for (let n = 0; n < budget && (start > from || end < to); n++) {
      if (start > from && (n % 2 === 1 || end === to))
        start = units.containing(start - 1)?.index ?? from;
      else end += units.containing(end)?.segment.length ?? 1;
    }
    from = start;
    to = end;
  }
  range.setStart(node, from);
  range.setEnd(node, to);
  return range;
}

/** Only an automatic hunt may trim a phrase from the spider's side. */
export function focusText(target: Target, personality: Personality, x: number): Target {
  if (target.material !== 'text' || target.text.length <= biteSize[personality]) return target;
  const fraction = Math.max(0, Math.min(1, (x - target.rect.left) / target.rect.width));
  const { startOffset, endOffset } = target.range;
  const range = biteRange(
    target.node,
    startOffset,
    endOffset,
    startOffset + Math.round(fraction * target.text.length),
    biteSize[personality],
  );
  return { ...target, range, text: range.toString(), rect: range.getBoundingClientRect() };
}

interface Cursor {
  next: Node | null;
  offset: number;
}
const cursors = new WeakMap<AbortSignal, Cursor>();
export const MAX_TEXT = 12000;
const MAX_NODES = 1800;
const MAX_RANGES = 80;
/** A manual walker bounds rejected nodes as well as accepted ones. TreeWalker.nextNode
 * can otherwise spend an unbounded slice skipping thousands of excluded siblings. */
function nextAfter(node: Node, root: Node, descend: boolean): Node | null {
  if (descend && node.firstChild) return node.firstChild;
  let next: Node | null = node;
  while (next && next !== root) {
    if (next.nextSibling) return next.nextSibling;
    next = next.parentNode;
  }
  return null;
}
function targetFromText(text: Text, offsetHint: number): TextTarget | null {
  if (text.length < 4 || text.length > MAX_TEXT) return null;
  const raw = text.data;
  let offset = Math.min(offsetHint, Math.max(0, raw.length - 4));
  while (offset > 0 && !/\s/.test(raw.charAt(offset - 1)) && offsetHint - offset < 32) offset--;
  while (offset < raw.length && /\s/.test(raw.charAt(offset))) offset++;
  // DOM offsets count UTF-16 units. Never cut through a joined glyph.
  const boundaries = graphemes.segment(raw);
  const boundary = (i: number) => boundaries.containing(i)?.index ?? raw.length;
  offset = boundary(offset);
  let end = boundary(offset + 64);
  if (end < raw.length) {
    const space = raw.lastIndexOf(' ', end);
    if (space > offset + 12) end = space;
  }
  while (end > offset && /\s/.test(raw.charAt(end - 1))) end--;
  if (end - offset < 4) return null;
  const range = document.createRange();
  range.setStart(text, offset);
  range.setEnd(text, end);
  let rects = range.getClientRects();
  // Long paragraphs often wrap: shorten the candidate until one source line fits.
  while (rects.length > 1 && end - offset > 9) {
    end = boundary(offset + Math.floor((end - offset) * 0.68));
    if (end === offset) return null;
    range.setEnd(text, end);
    rects = range.getClientRects();
  }
  if (rects.length !== 1 || !rects[0]) return null;
  return textTarget(text, range, rects[0]);
}

function textTarget(text: Text, range: Range, rect: DOMRect, hover = false): TextTarget | null {
  const element = text.parentElement;
  if (!element || !eligible(element)) return null;
  if (
    rect.width < (hover ? 1 : 22) ||
    rect.width > innerWidth * (hover ? 1 : 0.75) ||
    rect.height < 5 ||
    rect.top < (hover ? 6 : 45) ||
    rect.bottom > innerHeight - (hover ? 6 : 95) ||
    rect.left < 0 ||
    rect.right > innerWidth ||
    rect.height > 110
  )
    return null;
  const style = visibleTextStyle(element);
  if (!style) return null;
  // Fully clipped or covered text cannot become an apparent detached floating word.
  const center = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
  if (center && !element.contains(center) && !center.contains(element)) return null;
  return {
    material: 'text',
    range,
    element,
    node: text,
    text: range.toString(),
    rect,
    font: style.font,
    letterSpacing: style.letterSpacing,
    color: style.color,
  };
}

// The caret sits between two characters. In mixed writing directions it can
// instead land at the far end of the run. Only accept ink under the pointer.
function characterAt(node: Text, offset: number, x: number, y: number) {
  const range = new Range();
  function covers(start: number, end: number) {
    range.setStart(node, start);
    range.setEnd(node, end);
    for (const r of range.getClientRects())
      if (x >= r.left && x < r.right && y >= r.top && y < r.bottom) return true;
    return false;
  }
  if (offset < node.length && covers(offset, offset + 1)) return offset;
  if (offset > 0 && covers(offset - 1, offset)) return offset - 1;
  if (!covers(0, node.length)) return -1;
  // At most 14 splits under the text-node length limit.
  let low = 0,
    high = node.length;
  while (high - low > 1) {
    const mid = (low + high) >>> 1;
    if (covers(low, mid)) high = mid;
    else low = mid;
  }
  return low;
}

function wordAt(node: Text, offset: number, x: number, y: number, personality: Personality) {
  if (node.length > MAX_TEXT) return null;
  const i = characterAt(node, offset, x, y);
  if (i < 0) return null;
  const part = words.segment(node.data).containing(i);
  if (!part?.segment.trim()) return null;
  const end = part.index + part.segment.length;
  let range = biteRange(node, part.index, end, i, biteSize[personality]);
  let rects = range.getClientRects();
  // A wrapped word has no single rectangular footprint. Take just the pointed glyph.
  if (rects.length > 1) {
    range = biteRange(node, part.index, end, i, 1);
    rects = range.getClientRects();
  }
  const r = rects[0];
  return r && rects.length === 1 && x >= r.left && x < r.right && y >= r.top && y < r.bottom
    ? textTarget(node, range, r, true)
    : null;
}

export function targetAtPoint(
  x: number,
  y: number,
  personality: Personality = 'curious',
): Target | null {
  const hit = document.elementFromPoint(x, y);
  if (!(hit instanceof HTMLElement) || !materialEligible(hit)) return null;
  const object = hit.closest<HTMLElement>(
    'img,hr,[role="separator"],button,article,.card,[role="article"]',
  );
  if (object?.matches('img,hr,[role="separator"],button')) return targetFromElement(object, true);
  const caret = document.caretRangeFromPoint(x, y);
  if (caret?.startContainer instanceof Text && hit.contains(caret.startContainer)) {
    const target = wordAt(caret.startContainer, caret.startOffset, x, y, personality);
    if (target) return target;
  }
  // Empty space on a simple card belongs to the card. Never climb out of a protected hit.
  return object ? targetFromElement(object, true) : null;
}

/** Viewport seeds find deep-page text immediately; the session cursor also explores
 * progressively. At most 1,800 visited nodes / 80 ranges, in ~2ms cooperative slices. */
export function scanTargets(signal: AbortSignal): Promise<Target[]> {
  return new Promise((resolve) => {
    const result: Target[] = [];
    const body = document.body;
    if (!body || signal.aborted) {
      resolve(result);
      return;
    }
    let cursor = cursors.get(signal);
    if (!cursor) {
      cursor = { next: body.firstChild, offset: 0 };
      cursors.set(signal, cursor);
    }
    let timer = 0;
    const finish = (targets: Target[]) => {
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      resolve(targets);
    };
    const cancel = () => finish([]);
    signal.addEventListener('abort', cancel, { once: true });
    if (!cursor.next?.isConnected || !body.contains(cursor.next)) cursor.next = body.firstChild;
    const seeds = new Map<Node, number>();
    // Hit testing is bounded independently of document size, including nested scrollers.
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 6; col++) {
        const x = (innerWidth * (col + 0.5)) / 6;
        const y = 72 + (Math.max(1, innerHeight - 190) * (row + 0.5)) / 5;
        const hit = document.elementFromPoint(x, y);
        if (
          !(hit instanceof HTMLElement) ||
          hit === body ||
          hit === document.documentElement ||
          !materialEligible(hit)
        )
          continue;
        const caret = document.caretRangeFromPoint(x, y);
        const text = caret?.startContainer;
        if (
          caret &&
          text instanceof Text &&
          text.parentElement &&
          eligible(text.parentElement) &&
          !seeds.has(text)
        )
          seeds.set(text, caret.startOffset);
        const root = hit.closest('p,h1,h2,h3,h4,h5,h6,a,li,dt,dd,blockquote,figcaption') ?? hit;
        seeds.set(root, 0);
      }
    }
    // A visible word may appear as a seed, a child of a seed and in the
    // document walk. Its source and offset are the same in all three passes.
    const checked = new Set<Node>();
    const roots = seeds.keys();
    let root: Node = roots.next().value ?? body;
    let node: Node | null = root === body ? cursor.next : root;
    let seen = 0;
    const slice = () => {
      if (signal.aborted) {
        finish([]);
        return;
      }
      const start = performance.now();
      while (seen < MAX_NODES && result.length < MAX_RANGES) {
        if (root !== body && (!node || seen >= MAX_NODES / 2)) {
          root = seen < MAX_NODES / 2 ? (roots.next().value ?? body) : body;
          node = root === body ? cursor.next : root;
        }
        if (!node) {
          cursor.next = body.firstChild;
          cursor.offset = (cursor.offset + 37) % 128;
          finish(result);
          return;
        }
        const current: Node = node;
        seen++;
        const allowed =
          !(current instanceof Element) ||
          (current instanceof HTMLElement && materialEligible(current));
        node = nextAfter(current, root, allowed);
        if (root === body) cursor.next = node;
        if (allowed && !checked.has(current)) {
          checked.add(current);
          const target =
            current instanceof Text
              ? targetFromText(current, seeds.get(current) ?? cursor.offset)
              : current instanceof HTMLElement
                ? targetFromElement(current)
                : null;
          if (target) result.push(target);
        }
        if (performance.now() - start >= 2) {
          timer = window.setTimeout(slice, 16);
          return;
        }
      }
      if (root === body && !cursor.next) cursor.next = body.firstChild;
      finish(result);
    };
    // Even the first document walk runs outside the pointer/scroll event handler.
    timer = window.setTimeout(slice, 0);
  });
}
