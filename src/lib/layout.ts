import { newId } from './images';
import type { Chapter, Item, Page, PageElement, Scrapbook } from './types';

/** Page proportions (width : height). Everything on a page is stored in % so it scales to any size. */
export const PAGE_W = 540;
export const PAGE_H = 680;
export const PER_PAGE = 3;

export const CHAPTER_COLORS = ['#CFE3F7', '#F3D9C4', '#DDE8CF', '#EAD7F0', '#F5ECB0', '#D8DBE0'];

type Slot = { x: number; y: number; w: number; h: number };

/** Slot templates (in %) by number of items and their shapes. */
function slots(shapes: number[]): Slot[] {
  const n = shapes.length;
  if (n <= 1) return [{ x: 14, y: 12, w: 72, h: 72 }];
  if (n === 2) {
    const wide = shapes.every((a) => a > 1.1);
    return wide
      ? [
          { x: 10, y: 7, w: 74, h: 40 },
          { x: 16, y: 53, w: 74, h: 40 },
        ]
      : [
          { x: 6, y: 14, w: 42, h: 58 },
          { x: 52, y: 26, w: 42, h: 58 },
        ];
  }
  if (n === 3)
    return [
      { x: 8, y: 6, w: 58, h: 44 },
      { x: 54, y: 46, w: 38, h: 44 },
      { x: 8, y: 56, w: 40, h: 36 },
    ];
  // 4+: a loose grid, every other row nudged sideways so it doesn't look like a contact sheet
  const cols = n <= 4 ? 2 : 3;
  const rows = Math.ceil(n / cols);
  const cw = 86 / cols;
  const ch = 86 / rows;
  return Array.from({ length: n }, (_, i) => {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const nudge = r % 2 ? 2 : -2;
    return { x: 7 + c * cw + 1.5 + nudge, y: 7 + r * ch + 1.5, w: cw - 3, h: ch - 3 };
  });
}

/** Stable small rotation per element so the page looks hand-placed but doesn't change between loads. */
function tilt(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return ((Math.abs(h) % 50) / 10 - 2.5) * 0.9; // -2.25° … +2.25°
}

const isItem = (e: PageElement) => e.kind === 'item' && !!e.itemId;

/** Arrange the images on a page (keeping each one's aspect ratio). Text, tape, post-its etc. stay where they are. */
export function autoLayout(page: Page, itemsById: Map<string, Item>): Page {
  const decorations = page.elements.filter((e) => !isItem(e));
  const els = page.elements.filter((e) => isItem(e) && itemsById.has(e.itemId!));
  const shapes = els.map((e) => {
    const it = itemsById.get(e.itemId!)!;
    return it.width && it.height ? it.width / it.height : 1;
  });
  const boxes = slots(shapes);
  const placed: PageElement[] = els.map((e, i) => {
    const s = boxes[i % boxes.length];
    const a = shapes[i];
    const sw = (s.w / 100) * PAGE_W;
    const sh = (s.h / 100) * PAGE_H;
    const [w, h] = a > sw / sh ? [sw, sw / a] : [sh * a, sh];
    const x = (s.x / 100) * PAGE_W + (sw - w) / 2;
    const y = (s.y / 100) * PAGE_H + (sh - h) / 2;
    return {
      ...e,
      x: (x / PAGE_W) * 100,
      y: (y / PAGE_H) * 100,
      w: (w / PAGE_W) * 100,
      h: (h / PAGE_H) * 100,
      rotation: tilt(e.id),
      z: i + 1,
    };
  });
  // decorations sit above the images
  const top = placed.length;
  return { ...page, elements: [...placed, ...decorations.map((d, k) => ({ ...d, z: Math.max(d.z, top + k + 1) }))] };
}

const newPage = (chapterId: string | null): Page => ({ id: newId('pg'), chapterId, manual: false, elements: [] });

/** Index after the last page of a chapter (or of the unchaptered intro pages). */
function chapterEnd(book: Scrapbook, chapterId: string | null) {
  let last = -1;
  book.pages.forEach((p, i) => {
    if (p.chapterId === chapterId) last = i;
  });
  if (last >= 0) return last + 1;
  if (chapterId === null) return 0;
  // empty chapter: after the last page of any earlier chapter
  const order = book.chapters.map((c) => c.id);
  const idx = order.indexOf(chapterId);
  for (let k = idx - 1; k >= 0; k--) {
    const end = book.pages.map((p) => p.chapterId).lastIndexOf(order[k]);
    if (end >= 0) return end + 1;
  }
  return book.pages.filter((p) => p.chapterId === null).length;
}

const itemEl = (itemId: string): PageElement => ({ id: newId('el'), kind: 'item', itemId, x: 0, y: 0, w: 0, h: 0, rotation: 0, z: 1 });

/**
 * Put images on one particular page (index may be past the end → blank pages are added up to it).
 * An auto page is re-arranged with the new images; a hand-arranged page keeps its layout and the
 * new images are dropped in a small cascade in the middle, ready to be moved.
 */
export function addItemsToPage(book: Scrapbook, list: Item[], pageIndex: number, chapterId: string | null, itemsById: Map<string, Item>): Scrapbook {
  const pages = [...book.pages];
  while (pages.length <= pageIndex) pages.push({ ...newPage(chapterId), manual: true });
  const all = new Map(itemsById);
  list.forEach((i) => all.set(i.id, i));
  const target = pages[pageIndex];
  const els = list.map((i) => itemEl(i.id));
  const hasItems = target.elements.some(isItem);

  if (!target.manual || !hasItems) {
    pages[pageIndex] = { ...autoLayout({ ...target, elements: [...target.elements, ...els] }, all), manual: target.manual && hasItems };
  } else {
    const top = Math.max(0, ...target.elements.map((e) => e.z));
    const placed = els.map((e, k) => {
      const it = all.get(e.itemId!)!;
      const a = it.width && it.height ? it.width / it.height : 1;
      const w = 34;
      const h = ((w / 100) * PAGE_W) / a / PAGE_H * 100;
      return { ...e, x: 28 + k * 4, y: 24 + k * 4, w, h, rotation: tilt(e.id), z: top + k + 1 };
    });
    pages[pageIndex] = { ...target, elements: [...target.elements, ...placed] };
  }
  return { ...book, pages };
}

/** Put an item on the last page of a chapter, or on a new page if that one is full (perPage) or hand-arranged. */
export function addItemToBook(book: Scrapbook, item: Item, chapterId: string | null, itemsById: Map<string, Item>, perPage = PER_PAGE): Scrapbook {
  const pages = [...book.pages];
  const end = chapterEnd(book, chapterId);
  const lastIdx = end - 1;
  const last = lastIdx >= 0 && pages[lastIdx]?.chapterId === chapterId ? pages[lastIdx] : undefined;

  const el: PageElement = { id: newId('el'), kind: 'item', itemId: item.id, x: 0, y: 0, w: 0, h: 0, rotation: 0, z: 1 };
  const all = new Map(itemsById).set(item.id, item);

  if (last && !last.manual && last.elements.filter(isItem).length < perPage) {
    pages[lastIdx] = autoLayout({ ...last, elements: [...last.elements, el] }, all);
  } else {
    pages.splice(end, 0, autoLayout({ ...newPage(chapterId), elements: [el] }, all));
  }
  return { ...book, pages };
}

/** Drop every element pointing at a deleted item; re-flow auto pages; remove pages left empty. */
export function removeItemFromBook(book: Scrapbook, itemId: string, itemsById: Map<string, Item>): Scrapbook {
  const pages = book.pages
    .map((p) => {
      if (!p.elements.some((e) => e.itemId === itemId)) return p;
      const rest = { ...p, elements: p.elements.filter((e) => !(isItem(e) && e.itemId === itemId)) };
      return p.manual ? rest : autoLayout(rest, itemsById);
    })
    .filter((p) => p.elements.length > 0);
  return { ...book, pages };
}

/* ── Elements added by hand in edit mode ──────────────────── */

const pageRatio = PAGE_W / PAGE_H; // to turn a width % into the height % of a square

export function makeElement(kind: Exclude<PageElement['kind'], 'item'>, z: number): PageElement {
  const base = { id: newId('el'), kind, rotation: 0, z };
  switch (kind) {
    case 'text':
      return { ...base, x: 30, y: 44, w: 40, h: 9, text: 'Text', size: 5, color: '#1A1A1A' };
    case 'postit': {
      const w = 28;
      return { ...base, x: 36, y: 38, w, h: w * pageRatio, text: 'memo —', color: '#F5ECB0', rotation: 2.5 };
    }
    case 'tape':
      return { ...base, x: 40, y: 20, w: 20, h: 4, color: '#CFE3F7', rotation: -4 };
    case 'label':
      return { ...base, x: 34, y: 12, w: 32, h: 5, text: 'LABEL' };
    case 'index':
      return { ...base, x: 91, y: 30, w: 9, h: 20, text: 'TAB', color: '#F3D9C4' };
    case 'line':
      return { ...base, x: 30, y: 40, w: 0, h: 0, x2: 62, y2: 58, color: '#2B3BFF' };
  }
}

/** Firestore rejects `undefined` fields — drop them before saving. */
export const clean = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

export function newChapter(book: Scrapbook, title: string): Chapter {
  return { id: newId('ch'), title, color: CHAPTER_COLORS[book.chapters.length % CHAPTER_COLORS.length] };
}

export const itemIdsIn = (book: Scrapbook) =>
  new Set(book.pages.flatMap((p) => p.elements.filter(isItem).map((e) => e.itemId!)));
