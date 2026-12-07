export type Sub = { id: string; name: string };

export type Tab = {
  id: string;
  name: string;
  /** 'scrapbook' tabs show a scrapbook shelf above a masonry feed; 'cards' is the Sites-style card grid */
  view: 'scrapbook' | 'cards';
  subs: Sub[];
};

export type ItemType = 'image' | 'gif';

/* ── Scrapbooks ───────────────────────────────────────────── */

export type Chapter = { id: string; title: string; color: string };

export type ElementKind = 'item' | 'text' | 'line' | 'postit' | 'tape' | 'label' | 'index';

/** Something placed on a page. Coordinates are % of the page (x/w of width, y/h of height). */
export type PageElement = {
  id: string;
  kind: ElementKind;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  z: number;
  /** kind 'item': the library image */
  itemId?: string;
  /** text, postit, label, index */
  text?: string;
  /** text color / paper color for postit, tape, index */
  color?: string;
  /** text: font size in % of page width */
  size?: number;
  /** line: end point (x, y is the start) */
  x2?: number;
  y2?: number;
};

export type Paper = 'plain' | 'dot' | 'grid' | 'graph' | 'lined' | 'kraft' | 'tracing';

export type Page = {
  id: string;
  chapterId: string | null;
  /** background sheet; unset = grid on the left, lined on the right (the original look) */
  paper?: Paper;
  /** true once arranged by hand (step 5) → auto layout leaves it alone */
  manual: boolean;
  elements: PageElement[];
};

export type Scrapbook = {
  id: string;
  tabId: string;
  title: string;
  pinned: boolean;
  chapters: Chapter[];
  pages: Page[];
  createdAt: number;
  updatedAt: number;
};

/** Metadata only — the pixels live in `images/{imageId}` and `images/{thumbId}`. */
export type Item = {
  id: string;
  type: ItemType;
  tabId: string;
  subId: string | null;
  title: string;
  note: string;
  sourceUrl: string;
  tags: string[];
  colors: string[];
  width: number;
  height: number;
  imageId: string;
  thumbId: string;
  /** stored size of the full image in bytes (approx.) */
  bytes: number;
  createdAt: number;
  updatedAt: number;
};
