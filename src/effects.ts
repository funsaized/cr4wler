import { letters, type Target } from './targets';
import type { Personality } from './types';
import type { MaterialPaint } from './materials';

export type Effect = 'peel' | 'shear' | 'scatter' | 'disassemble' | 'erase';
interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
type Shard = Box & {
  dx: number;
  dy: number;
  rotation: number;
  skew: number;
  scaleX: number;
  scaleY: number;
  initialOpacity: number;
  opacity: number;
  color: string;
} & (
    | { kind: 'text'; text: string }
    | { kind: 'thread' }
    | { kind: 'tile'; bitmap: HTMLCanvasElement; source: Box }
  );
export interface Clip {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
/** One committed bite. Its source survives scrolling even when its overlay is unmounted. */
export interface Fragment {
  id: number;
  target: Target;
  effect: Effect;
  personality: Personality;
  impact: { x: number; y: number; dx: number; dy: number };
  materialPaint?: MaterialPaint;
  shards: Shard[];
  shardLimit: number;
  progress: number;
  settleProgress: number;
  clip: Clip;
  el: HTMLSpanElement | null;
  sourceMasked: boolean;
  /** Last non-empty source rectangle in document coordinates. */
  source: DOMRect;
  intensity: number;
  clips: HTMLElement[];
  liveScroll: boolean;
  layoutDirty: boolean;
}
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const ease = (t: number) => t * t * (3 - 2 * t);
function noise(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
const initial = {
  dx: 0,
  dy: 0,
  rotation: 0,
  skew: 0,
  scaleX: 1,
  scaleY: 1,
  opacity: 1,
  initialOpacity: 1,
};

/** At most 16 short inert runs. One seeded layout survives every remount. */
export function layoutShards(record: Fragment): Shard[] {
  const { target, effect, id, intensity, personality, impact, shardLimit } = record;
  if (target.material !== 'text') return layoutMaterial(record);
  const chars = letters(target.text);
  const feral = personality === 'feral';
  const energy = feral ? 1.35 : personality === 'dreamy' ? 0.62 : 0.85;
  const limit = Math.min(shardLimit, chars.length);
  const count = feral
    ? limit
    : effect === 'shear'
      ? 3
      : effect === 'peel'
        ? Math.min(4, limit)
        : limit;
  const shards: Shard[] = [];
  let offset = 0;
  const force = 0.62 + intensity * 0.66;
  for (let i = 0; i < count; i++) {
    const text = chars
      .slice(Math.floor((i * chars.length) / count), Math.floor(((i + 1) * chars.length) / count))
      .join('');
    if (!text) continue;
    const range = document.createRange();
    range.setStart(target.node, target.range.startOffset + offset);
    offset += text.length;
    range.setEnd(target.node, target.range.startOffset + offset);
    const box = range.getBoundingClientRect();
    const n = noise(id * 31 + i);
    const m = noise(id * 19 + i * 3);
    const shard: Shard = {
      ...initial,
      kind: 'text',
      text,
      color: target.color,
      x: box.x - target.rect.x,
      y: box.y - target.rect.y,
      width: box.width,
      height: Math.max(5, box.height),
    };
    // The effect controls distance and distortion. The claw sets the pull direction.
    let travel: number;
    switch (effect) {
      case 'peel':
        travel = Math.hypot((30 + n * 20) * force, (26 + m * 30) * force);
        shard.scaleX = 1.04 + intensity * 0.15;
        shard.scaleY = 1.08;
        shard.skew = 7 * 0.35;
        break;
      case 'shear':
        travel = Math.hypot((i - 1) * 17 * force, (i % 2 ? 9 : 14) * force);
        shard.skew = (i % 2 ? -1 : 1) * (15 + intensity * 12) * 0.35;
        shard.scaleX = 1.08;
        break;
      case 'scatter':
        travel = Math.hypot(
          ((i / Math.max(1, count - 1) - 0.5) * 38 + (n - 0.5) * 32) * force,
          (m - 0.54) * 100 * force,
        );
        shard.scaleX = shard.scaleY = 0.83 + m * 0.46;
        break;
      case 'disassemble':
        travel = Math.hypot((n - 0.5) * 18 * force, (10 + m * 30) * force);
        shard.scaleY = 0.73 + n * 0.38;
        shard.opacity = i % 5 === 3 ? 0.72 : 0.94;
        break;
      case 'erase':
        travel = Math.hypot((10 + i * 2.2) * force, (n - 0.5) * 11);
        shard.scaleX = 0.64 + n * 0.35;
        shard.scaleY = 0.65 + m * 0.3;
        shard.opacity = i % 4 === 0 ? 0.72 : 0.28;
        break;
      default:
        throw Error(`Unsupported effect ${effect satisfies never}`);
    }
    const distance = (16 + travel * 0.35) * energy;
    const spread = (n - 0.5) * (feral ? 24 : 9);
    shard.dx = impact.dx * distance - impact.dy * spread;
    shard.dy = impact.dy * distance + impact.dx * spread;
    shard.rotation = (n - 0.5) * (feral ? 42 : 18);
    shard.scaleX = clamp(shard.scaleX, 0.87, 1.08);
    shard.scaleY = clamp(shard.scaleY, 0.87, 1.08);
    shards.push(shard);
  }
  return shards;
}
function distanceToImpact(shard: Box, impact: Fragment['impact']) {
  return Math.hypot(shard.x + shard.width / 2 - impact.x, shard.y + shard.height / 2 - impact.y);
}
function layoutMaterial(record: Fragment): Shard[] {
  const { target, materialPaint: appearance, impact, intensity, shardLimit } = record;
  const energetic = record.personality === 'feral';
  const dreamy = record.personality === 'dreamy';
  const force = (0.6 + intensity * 0.55) * (energetic ? 1.4 : dreamy ? 0.55 : 0.85);
  const shards: Shard[] = [];
  const color = appearance?.border ?? target.color;
  const bitmap = appearance?.bitmap;
  if (bitmap) {
    const grid = target.material === 'image' ? (shardLimit < 9 ? 2 : 3) : 1;
    const width = target.rect.width / grid,
      height = target.rect.height / grid;
    for (let row = 0; row < grid; row++)
      for (let col = 0; col < grid; col++) {
        shards.push({
          ...initial,
          kind: 'tile',
          bitmap,
          color,
          x: col * width,
          y: row * height,
          width,
          height,
          source: {
            x: bitmap.width * (col / grid),
            y: bitmap.height * (row / grid),
            width: bitmap.width * (1 / grid),
            height: bitmap.height * (1 / grid),
          },
        });
      }
    const ranked = [...shards].sort(
      (a, b) => distanceToImpact(a, impact) - distanceToImpact(b, impact),
    );
    const moved = target.material === 'panel' ? 1 : energetic ? 4 : dreamy ? 2 : 1;
    for (const shard of ranked.slice(0, moved)) {
      const i = shards.indexOf(shard),
        n = noise(record.id * 31 + i);
      const distance = (target.material === 'panel' ? 4 : 10 + n * 5) * force;
      shard.dx = impact.dx * distance;
      shard.dy = impact.dy * distance;
      shard.rotation = (n - 0.5) * (target.material === 'panel' ? 3 : 9) * force;
      shard.skew = target.material === 'panel' ? impact.dx * 3 * force : 0;
      shard.scaleY = 1 - (target.material === 'panel' ? 0.035 : dreamy ? 0.08 : 0.025) * force;
    }
    if (!appearance.tear) return shards;
  }
  if (target.material === 'rule') {
    const width = target.rect.width / 3;
    const height = Math.max(1, appearance?.thickness ?? 1);
    for (let i = 0; i < 3; i++) {
      shards.push({
        ...initial,
        kind: 'thread',
        color,
        x: i * width,
        y: 0,
        width,
        height,
        dx: impact.dx * (i === 1 ? 7 : 3) * force,
        dy: impact.dy * (i === 1 ? 7 : 3) * force,
        rotation: (i - 1) * 4 * force,
      });
    }
    return shards;
  }
  // Unsupported sources retain their pixels. Only a small rim unravels.
  const count = Math.min(energetic ? 5 : dreamy ? 4 : 3, shardLimit - shards.length);
  const horizontal = impact.y < 6 || impact.y > target.rect.height - 6;
  const tear = appearance?.tear;
  const edge = horizontal
    ? clamp(impact.x, 12, target.rect.width - 12)
    : clamp(impact.y, 12, target.rect.height - 12);
  for (let i = 0; i < count; i++) {
    const n = noise(record.id * 17 + i),
      length = 7 + n * 8;
    const thickness = Math.max(1, appearance?.thickness ?? 1);
    const shard: Shard = {
      ...initial,
      kind: 'thread',
      color,
      x: horizontal ? edge + (i - count / 2) * 9 : impact.x,
      y: horizontal ? impact.y : edge + (i - count / 2) * 9,
      width: horizontal ? length : thickness,
      height: horizontal ? thickness : length,
    };
    if (tear) {
      shard.x = tear.x + (horizontal ? (i * tear.width) / count : 0);
      shard.y = tear.y + (horizontal ? 0 : (i * tear.height) / count);
      shard.width = horizontal ? tear.width / count : tear.width;
      shard.height = horizontal ? tear.height : tear.height / count;
    }
    shard.initialOpacity = tear ? 1 : 0;
    shard.opacity = 0.85;
    shard.dx = impact.dx * (13 + n * 12) * force;
    shard.dy = impact.dy * (13 + n * 12) * force;
    shard.rotation = (n - 0.5) * 28 * force;
    shards.push(shard);
  }
  return shards;
}
export function mount(record: Fragment, parent: HTMLElement): void {
  const el = document.createElement('span');
  el.className = 'piece';
  el.dataset.recordId = String(record.id);
  el.dataset.effect = record.effect;
  el.dataset.material = record.target.material;
  if (record.materialPaint?.fallback) el.dataset.fallback = record.materialPaint.fallback;
  el.setAttribute('aria-hidden', 'true');
  record.el = el;
  rebuild(record);
  parent.append(el);
}
function drawTile(
  ctx: CanvasRenderingContext2D,
  shard: Extract<Shard, { kind: 'tile' }>,
  size: Pick<Box, 'width' | 'height'>,
) {
  const { x, y, width, height } = shard.source;
  ctx.drawImage(shard.bitmap, x, y, width, height, 0, 0, size.width, size.height);
}
export function rebuild(record: Fragment): void {
  if (!record.el) return;
  record.el.replaceChildren();
  for (const shard of record.shards) {
    let el: HTMLElement;
    if (shard.kind === 'tile') {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(shard.source.width));
      canvas.height = Math.max(1, Math.round(shard.source.height));
      const ctx = canvas.getContext('2d');
      if (ctx) drawTile(ctx, shard, canvas);
      el = canvas;
    } else {
      el = document.createElement('span');
      if (shard.kind === 'text') el.textContent = shard.text;
      else el.style.background = shard.color;
    }
    el.className = 'shard';
    el.style.height = el.style.lineHeight = `${shard.height}px`;
    el.style.color = shard.color;
    if (shard.kind !== 'text') {
      el.style.width = `${shard.width}px`;
      el.style.transformOrigin = '0 0';
    }
    record.el.append(el);
  }
  if (record.target.material === 'text') {
    record.el.style.font = record.target.font;
    record.el.style.letterSpacing = record.target.letterSpacing;
  }
}
function progress(record: Fragment, i: number): number {
  const stagger = record.effect === 'peel' ? 0 : (i / Math.max(1, record.shards.length - 1)) * 0.19;
  const release = 0.42 + stagger * 0.4;
  // Brief tension lets the reaching claw arrive before the break.
  if (record.progress < release) return -Math.sin((record.progress / release) * Math.PI) * 0.035;
  const t = ease(clamp((record.progress - release) / (1 - release), 0, 1));
  const settle = record.settleProgress;
  // Only three pieces drift or hang briefly. Every offset returns to its seeded
  // persistent scar; no perpetual fragment loop or additional animation clock.
  const drift =
    record.progress === 1 && i < 3
      ? Math.sin(settle * Math.PI) * (1 - settle) * (i % 2 ? -0.09 : 0.12)
      : 0;
  return t + drift;
}
/** The reaching claw and material share this one projection, including tension. */
export function gripPosition(record: Fragment): { x: number; y: number } {
  const { impact, shards } = record;
  let index = -1,
    nearest = Infinity;
  for (const [i, shard] of shards.entries()) {
    if (shard.kind === 'thread' && record.target.material !== 'rule') continue;
    const distance = distanceToImpact(shard, impact);
    if (distance < nearest) {
      index = i;
      nearest = distance;
    }
  }
  const shard = shards[index];
  if (!shard) return { x: record.target.rect.x + impact.x, y: record.target.rect.y + impact.y };
  const t = progress(record, index);
  const originY = shard.kind === 'text' ? shard.height / 2 : 0;
  const y = (impact.y - shard.y - originY) * (1 + (shard.scaleY - 1) * t);
  const x =
    (impact.x - shard.x) * (1 + (shard.scaleX - 1) * t) +
    Math.tan((shard.skew * t * Math.PI) / 180) * y;
  const angle = (shard.rotation * t * Math.PI) / 180;
  return {
    x: record.target.rect.x + shard.x + shard.dx * t + x * Math.cos(angle) - y * Math.sin(angle),
    y:
      record.target.rect.y +
      shard.y +
      shard.dy * t +
      originY +
      x * Math.sin(angle) +
      y * Math.cos(angle),
  };
}
export function place(record: Fragment): void {
  const el = record.el;
  if (!el) return;
  const rect = record.target.rect;
  el.style.transform = `translate3d(${rect.x}px,${rect.y}px,0)`;
  el.style.width = `${rect.width}px`;
  el.style.height = `${rect.height}px`;
  el.style.clipPath = `inset(${record.clip.top - rect.top}px ${rect.right - record.clip.right}px ${rect.bottom - record.clip.bottom}px ${record.clip.left - rect.left}px)`;
  paint(record);
}
/** Write-only animation. Geometry is measured only on acquisition and layout events. */
export function paint(record: Fragment): void {
  if (!record.el) return;
  const active = record.progress < 1 || record.settleProgress < 1;
  record.el.dataset.phase = record.progress < 1 ? 'strike' : active ? 'settle' : 'aftermath';
  record.el.style.willChange = active ? 'transform' : 'auto';
  for (const [i, shard] of record.shards.entries()) {
    const el = record.el.children[i];
    if (!(el instanceof HTMLElement)) continue;
    const t = progress(record, i);
    el.style.transform = `translate(${shard.x + shard.dx * t}px,${shard.y + shard.dy * t}px) rotate(${shard.rotation * t}deg) skewX(${shard.skew * t}deg) scale(${1 + (shard.scaleX - 1) * t},${1 + (shard.scaleY - 1) * t})`;
    const opacity = shard.initialOpacity;
    el.style.opacity = String(clamp(opacity + (shard.opacity - opacity) * t, 0, 1));
  }
}
/** Overflow uses one shared, viewport-sized surface, preserving visible scars even
 * when reflow brings more than the DOM projection budget back into the viewport. */
export function draw(record: Fragment, ctx: CanvasRenderingContext2D): void {
  const rect = record.target.rect;
  ctx.save();
  ctx.beginPath();
  ctx.rect(
    record.clip.left,
    record.clip.top,
    record.clip.right - record.clip.left,
    record.clip.bottom - record.clip.top,
  );
  ctx.clip();
  if (record.target.material === 'text') {
    ctx.font = record.target.font;
    ctx.textBaseline = 'alphabetic';
    if ('letterSpacing' in ctx) ctx.letterSpacing = record.target.letterSpacing;
  }
  for (const [i, shard] of record.shards.entries()) {
    const t = progress(record, i);
    ctx.save();
    ctx.translate(
      rect.x + shard.x + shard.dx * t,
      rect.y + shard.y + shard.dy * t + (shard.kind === 'text' ? shard.height * 0.5 : 0),
    );
    ctx.rotate((shard.rotation * t * Math.PI) / 180);
    ctx.transform(1, 0, Math.tan((shard.skew * t * Math.PI) / 180), 1, 0, 0);
    ctx.scale(1 + (shard.scaleX - 1) * t, 1 + (shard.scaleY - 1) * t);
    const opacity = shard.initialOpacity;
    ctx.globalAlpha = clamp(opacity + (shard.opacity - opacity) * t, 0, 1);
    ctx.fillStyle = shard.color;
    if (shard.kind === 'tile') drawTile(ctx, shard, shard);
    else if (shard.kind === 'thread') ctx.fillRect(0, 0, shard.width, shard.height);
    else {
      const metrics = ctx.measureText(shard.text);
      ctx.fillText(
        shard.text,
        0,
        (metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2,
      );
    }
    ctx.restore();
  }
  ctx.restore();
}
