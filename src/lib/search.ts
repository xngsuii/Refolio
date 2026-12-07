import type { Item, Tab } from './types';

/*
 * Query syntax (header search box):
 *   chair chrome      → every word must appear in title, memo, source, tags, tab or sub name
 *   #chrome           → items tagged "chrome" (prefix match: #chr also works)
 *   color filter      → separate param (?color=D9622B), items with a close extracted color
 */

export type ParsedQuery = { words: string[]; tags: string[] };

export function parseQuery(q: string): ParsedQuery {
  const words: string[] = [];
  const tags: string[] = [];
  for (const raw of q.toLowerCase().split(/[\s,]+/)) {
    if (!raw) continue;
    if (raw.startsWith('#')) {
      const t = raw.replace(/^#+/, '');
      if (t) tags.push(t);
    } else words.push(raw);
  }
  return { words, tags };
}

/* ── Color distance (CIE Lab, ΔE76) ───────────────────────── */

function hexToRgb(hex: string) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToLab([r, g, b]: number[]) {
  const lin = (c: number) => {
    c /= 255;
    return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92;
  };
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const [fx, fy, fz] = [f(x), f(y), f(z)];
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

const labCache = new Map<string, number[]>();
function lab(hex: string) {
  let v = labCache.get(hex);
  if (!v) {
    v = rgbToLab(hexToRgb(hex));
    labCache.set(hex, v);
  }
  return v;
}

export function colorDistance(a: string, b: string) {
  const [l1, a1, b1] = lab(a);
  const [l2, a2, b2] = lab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

/** Closest distance between a target color and any of the item's colors. */
export function colorScore(item: Item, target: string) {
  return item.colors.reduce((best, c) => Math.min(best, colorDistance(c, target)), Infinity);
}

export const COLOR_MATCH = 22; // ΔE under this counts as "the same color family"

/* ── Search ───────────────────────────────────────────────── */

export type SearchOptions = { q: string; color?: string; tabId?: string };

export function searchItems(items: Item[], tabs: Tab[], { q, color, tabId }: SearchOptions): Item[] {
  const { words, tags } = parseQuery(q);
  const target = color ? `#${color.replace('#', '')}` : '';

  const hay = (i: Item) => {
    const tab = tabs.find((t) => t.id === i.tabId);
    const sub = tab?.subs.find((s) => s.id === i.subId);
    return [i.title, i.note, i.sourceUrl, i.tags.join(' '), tab?.name, sub?.name].join(' ').toLowerCase();
  };

  let out = items.filter((i) => {
    if (tabId && i.tabId !== tabId) return false;
    if (tags.length && !tags.every((t) => i.tags.some((it) => it.startsWith(t)))) return false;
    if (words.length) {
      const h = hay(i);
      if (!words.every((w) => h.includes(w))) return false;
    }
    if (target && colorScore(i, target) > COLOR_MATCH) return false;
    return true;
  });

  // with a color filter, closest colors first; otherwise keep newest first
  if (target) out = [...out].sort((a, b) => colorScore(a, target) - colorScore(b, target));
  return out;
}

/** Most used tags, for quick filter chips. */
export function topTags(items: Item[], limit = 24) {
  const counts = new Map<string, number>();
  for (const i of items) for (const t of i.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit);
}
