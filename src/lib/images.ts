import { doc, getDoc, getDocFromCache, setDoc, writeBatch } from 'firebase/firestore';
import { db } from './firebase';

/*
 * Images are stored INSIDE Firestore as base64 data URLs (free Spark plan, no Firebase Storage).
 * A Firestore document holds at most 1 MiB, so:
 *  - still images are compressed until the data URL fits in one document
 *  - GIFs keep their animation, so they are stored as-is and split across several documents if large
 *
 * Layout:
 *   images/{id}        → { data }                 (one part)
 *   images/{id}        → { parts: n }  +  images/{id}_0 … {id}_{n-1} → { data }   (split)
 */

const FULL_MAX_PX = 1600;
const FULL_LIMIT = 700_000; // chars of data URL (~520 KB of image)
const THUMB_MAX_PX = 500;
const THUMB_LIMIT = 90_000;
const PART_SIZE = 700_000;
export const GIF_MAX_BYTES = 5 * 1024 * 1024;

export const newId = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/* ── Encoding ─────────────────────────────────────────────── */

function drawScaled(bmp: ImageBitmap, maxPx: number) {
  const r = Math.min(1, maxPx / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * r));
  c.height = Math.max(1, Math.round(bmp.height * r));
  const ctx = c.getContext('2d')!;
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  return c;
}

/** Shrinks quality, then size, until the data URL is under `limit` characters. */
function encode(bmp: ImageBitmap, maxPx: number, limit: number) {
  let px = maxPx;
  let canvas = drawScaled(bmp, px);
  let q = 0.85;
  const type = canvas.toDataURL('image/webp').startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';
  for (let i = 0; i < 16; i++) {
    const url = canvas.toDataURL(type, q);
    if (url.length <= limit) return { url, canvas };
    q -= 0.1;
    if (q < 0.45) {
      px = Math.round(px * 0.8);
      canvas = drawScaled(bmp, px);
      q = 0.8;
    }
  }
  throw new Error('Image is too large to store.');
}

function readAsDataURL(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

/* ── Colors ───────────────────────────────────────────────── */

const hex = (n: number) => n.toString(16).padStart(2, '0');

/** Up to 5 dominant colors, by bucketing pixels of the thumbnail. */
export function extractColors(canvas: HTMLCanvasElement, count = 5): string[] {
  const size = 64;
  const c = document.createElement('canvas');
  const r = Math.min(1, size / Math.max(canvas.width, canvas.height));
  c.width = Math.max(1, Math.round(canvas.width * r));
  c.height = Math.max(1, Math.round(canvas.height * r));
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(canvas, 0, 0, c.width, c.height);
  const { data } = ctx.getImageData(0, 0, c.width, c.height);

  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue; // skip transparent
    const R = data[i], G = data[i + 1], B = data[i + 2];
    const key = ((R >> 4) << 8) | ((G >> 4) << 4) | (B >> 4);
    const s = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    s.n++; s.r += R; s.g += G; s.b += B;
    buckets.set(key, s);
  }

  const sorted = [...buckets.values()]
    .map((s) => ({ n: s.n, r: s.r / s.n, g: s.g / s.n, b: s.b / s.n }))
    .sort((a, b) => b.n - a.n);

  const picked: typeof sorted = [];
  for (const c2 of sorted) {
    const far = picked.every((p) => Math.hypot(p.r - c2.r, p.g - c2.g, p.b - c2.b) > 48);
    if (far) picked.push(c2);
    if (picked.length === count) break;
  }
  return picked.map((p) => `#${hex(Math.round(p.r))}${hex(Math.round(p.g))}${hex(Math.round(p.b))}`.toUpperCase());
}

/* ── Prepare (in the browser, before saving) ──────────────── */

export type Prepared = {
  type: 'image' | 'gif';
  full: string; // data URL
  thumb: string; // data URL
  width: number;
  height: number;
  colors: string[];
  bytes: number;
};

export async function prepareImage(file: File): Promise<Prepared> {
  if (!file.type.startsWith('image/')) throw new Error('Not an image file.');
  const isGif = file.type === 'image/gif';
  if (isGif && file.size > GIF_MAX_BYTES) throw new Error('GIF is over 5 MB.');

  const bmp = await createImageBitmap(file); // GIF → first frame
  const thumb = encode(bmp, THUMB_MAX_PX, THUMB_LIMIT);
  const colors = extractColors(thumb.canvas);

  let full: string;
  if (isGif) {
    full = await readAsDataURL(file); // keep animation
  } else {
    full = encode(bmp, FULL_MAX_PX, FULL_LIMIT).url;
  }
  const out: Prepared = {
    type: isGif ? 'gif' : 'image',
    full,
    thumb: thumb.url,
    width: bmp.width,
    height: bmp.height,
    colors,
    bytes: Math.round((full.length * 3) / 4),
  };
  bmp.close();
  return out;
}

/* ── Save / load / delete ─────────────────────────────────── */

export async function saveImageData(id: string, dataUrl: string) {
  if (dataUrl.length <= PART_SIZE) {
    await setDoc(doc(db, 'images', id), { data: dataUrl });
  } else {
    const parts = Math.ceil(dataUrl.length / PART_SIZE);
    for (let k = 0; k < parts; k++) {
      // one write per part: a batch is capped at 10 MiB, but sequential writes keep each request small
      await setDoc(doc(db, 'images', `${id}_${k}`), { data: dataUrl.slice(k * PART_SIZE, (k + 1) * PART_SIZE) });
    }
    await setDoc(doc(db, 'images', id), { parts });
  }
  cache.set(id, Promise.resolve(dataUrl));
}

/** Images never change after upload, so read from the local cache first. */
async function readDoc(id: string) {
  const ref = doc(db, 'images', id);
  try {
    const snap = await getDocFromCache(ref);
    if (snap.exists()) return snap.data();
  } catch {
    /* not cached yet */
  }
  const snap = await getDoc(ref);
  return snap.exists() ? snap.data() : null;
}

const cache = new Map<string, Promise<string>>();

export function loadImage(id: string): Promise<string> {
  if (!id) return Promise.resolve('');
  let p = cache.get(id);
  if (!p) {
    p = (async () => {
      const d = await readDoc(id);
      if (!d) return '';
      if (typeof d.data === 'string') return d.data as string;
      const parts = Number(d.parts) || 0;
      const chunks = await Promise.all(Array.from({ length: parts }, (_, k) => readDoc(`${id}_${k}`)));
      return chunks.map((c) => (c?.data as string) ?? '').join('');
    })().catch((err) => {
      cache.delete(id);
      throw err;
    });
    cache.set(id, p);
  }
  return p;
}

export async function deleteImageData(id: string) {
  cache.delete(id);
  const d = await readDoc(id).catch(() => null);
  const parts = Number(d?.parts) || 0;
  const batch = writeBatch(db);
  for (let k = 0; k < parts; k++) batch.delete(doc(db, 'images', `${id}_${k}`));
  batch.delete(doc(db, 'images', id));
  await batch.commit();
}
