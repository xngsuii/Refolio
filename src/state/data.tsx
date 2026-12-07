import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DEFAULT_TABS } from '../data/tabs';
import { db } from '../lib/firebase';
import { deleteImageData, newId, saveImageData, type Prepared } from '../lib/images';
import { addItemToBook, addItemsToPage, clean, itemIdsIn, newChapter, removeItemFromBook } from '../lib/layout';
import type { Item, Scrapbook, Tab } from '../lib/types';

export type NewItemMeta = Pick<Item, 'tabId' | 'subId' | 'title' | 'note' | 'sourceUrl' | 'tags'>;

type Data = {
  ready: boolean;
  error: string;
  tabs: Tab[];
  items: Item[];
  itemsById: Map<string, Item>;
  scrapbooks: Scrapbook[];
  saveTabs: (tabs: Tab[]) => Promise<void>;
  addItem: (img: Prepared, meta: NewItemMeta) => Promise<string>;
  updateItem: (id: string, patch: Partial<Item>) => Promise<void>;
  deleteItem: (item: Item) => Promise<void>;
  /** several at once (scrapbooks are updated in one write each) */
  deleteItems: (items: Item[]) => Promise<void>;
  createScrapbook: (tabId: string, title: string) => Promise<string>;
  updateScrapbook: (id: string, patch: Partial<Omit<Scrapbook, 'id'>>) => Promise<void>;
  deleteScrapbook: (id: string) => Promise<void>;
  addToScrapbook: (bookId: string, item: Item, chapterId: string | null) => Promise<void>;
  /** opts.pageIndex: put them all on that page · opts.perPage: how many per page when filling automatically */
  addManyToScrapbook: (bookId: string, items: Item[], chapterId: string | null, opts?: { pageIndex?: number; perPage?: number }) => Promise<void>;
  addChapter: (bookId: string, title: string) => Promise<string>;
};

const DataContext = createContext<Data | null>(null);

export function useData() {
  const d = useContext(DataContext);
  if (!d) throw new Error('useData must be used inside <DataProvider>');
  return d;
}

const tabsRef = doc(db, 'meta', 'tabs');

/** Older/partial tab records → full Tab objects. */
function normalizeTabs(raw: unknown): Tab[] {
  if (!Array.isArray(raw)) return DEFAULT_TABS;
  return raw.map((t) => ({
    id: String(t.id),
    name: String(t.name ?? t.id),
    view: t.view === 'cards' ? 'cards' : 'scrapbook',
    subs: Array.isArray(t.subs) ? t.subs.map((s: { id: string; name: string }) => ({ id: String(s.id), name: String(s.name) })) : [],
  }));
}

function normalizeBook(id: string, d: Record<string, unknown>): Scrapbook {
  return {
    id,
    tabId: String(d.tabId ?? ''),
    title: String(d.title ?? 'Untitled'),
    pinned: Boolean(d.pinned),
    chapters: Array.isArray(d.chapters) ? (d.chapters as Scrapbook['chapters']) : [],
    pages: Array.isArray(d.pages) ? (d.pages as Scrapbook['pages']) : [],
    createdAt: Number(d.createdAt) || 0,
    updatedAt: Number(d.updatedAt) || 0,
  };
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [tabs, setTabs] = useState<Tab[]>(DEFAULT_TABS);
  const [items, setItems] = useState<Item[]>([]);
  const [tabsReady, setTabsReady] = useState(false);
  const [itemsReady, setItemsReady] = useState(false);
  const [scrapbooks, setScrapbooks] = useState<Scrapbook[]>([]);
  const [booksReady, setBooksReady] = useState(false);
  const [error, setError] = useState('');
  const itemsById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  useEffect(() => {
    const onErr = (e: Error) => setError(e.message);
    let itemsLoaded = false;
    // includeMetadataChanges: also hear "the server confirmed the cached result",
    // otherwise an empty cached result never turns into "loaded".
    const meta = { includeMetadataChanges: true };
    const unTabs = onSnapshot(
      tabsRef,
      meta,
      (snap) => {
        if (snap.exists()) {
          setTabs(normalizeTabs(snap.data().tabs));
          setTabsReady(true);
        } else if (!snap.metadata.fromCache) {
          // first visit ever: create the default tab list
          setDoc(tabsRef, { tabs: DEFAULT_TABS }).catch(onErr);
          setTabsReady(true);
        }
      },
      onErr,
    );
    const unItems = onSnapshot(
      query(collection(db, 'items'), orderBy('createdAt', 'desc')),
      meta,
      (snap) => {
        if (snap.docChanges().length || !itemsLoaded) {
          setItems(snap.docs.map((d) => ({ ...(d.data() as Omit<Item, 'id'>), id: d.id })));
        }
        if (!snap.metadata.fromCache || snap.size > 0) {
          itemsLoaded = true;
          setItemsReady(true);
        }
      },
      onErr,
    );
    const unBooks = onSnapshot(
      query(collection(db, 'scrapbooks'), orderBy('createdAt', 'asc')),
      (snap) => {
        setScrapbooks(snap.docs.map((d) => normalizeBook(d.id, d.data())));
        setBooksReady(true);
      },
      onErr,
    );
    return () => {
      unTabs();
      unItems();
      unBooks();
    };
  }, []);

  const bookRef = (id: string) => doc(db, 'scrapbooks', id);
  const findBook = (id: string) => {
    const b = scrapbooks.find((s) => s.id === id);
    if (!b) throw new Error('Scrapbook not found');
    return b;
  };
  const writeBook = (b: Scrapbook) => {
    const { id, ...rest } = b;
    return setDoc(bookRef(id), clean({ ...rest, updatedAt: Date.now() }));
  };

  async function deleteItems(list: Item[]) {
    if (!list.length) return;
    const ids = new Set(list.map((i) => i.id));
    await Promise.all(list.map((i) => deleteDoc(doc(db, 'items', i.id))));
    // take them off every scrapbook page — one write per book, all ids at once
    const rest = new Map(itemsById);
    ids.forEach((id) => rest.delete(id));
    await Promise.all(
      scrapbooks
        .filter((b) => [...itemIdsIn(b)].some((id) => ids.has(id)))
        .map((b) => writeBook([...ids].reduce((acc, id) => removeItemFromBook(acc, id, rest), b))),
    );
    await Promise.all(list.flatMap((i) => [deleteImageData(i.imageId), deleteImageData(i.thumbId)])).catch(() => {
      /* items are gone either way; orphaned image docs are harmless */
    });
  }

  const value = useMemo<Data>(
    () => ({
      ready: tabsReady && itemsReady && booksReady,
      error,
      tabs,
      items,
      itemsById,
      scrapbooks,
      async saveTabs(next) {
        setTabs(next); // optimistic
        await setDoc(tabsRef, { tabs: next });
      },
      async addItem(img, meta) {
        const id = newId('it');
        const imageId = newId('im');
        const thumbId = `${imageId}_th`;
        await saveImageData(imageId, img.full);
        await saveImageData(thumbId, img.thumb);
        const now = Date.now();
        const item: Omit<Item, 'id'> = {
          ...meta,
          type: img.type,
          colors: img.colors,
          width: img.width,
          height: img.height,
          imageId,
          thumbId,
          bytes: img.bytes,
          createdAt: now,
          updatedAt: now,
        };
        await setDoc(doc(db, 'items', id), item);
        return id;
      },
      async updateItem(id, patch) {
        const { id: _ignore, ...rest } = patch;
        void _ignore;
        await updateDoc(doc(db, 'items', id), { ...rest, updatedAt: Date.now() });
      },
      deleteItem: (item) => deleteItems([item]),
      deleteItems,
      async createScrapbook(tabId, title) {
        const id = newId('sb');
        const now = Date.now();
        await setDoc(bookRef(id), { tabId, title, pinned: false, chapters: [], pages: [], createdAt: now, updatedAt: now });
        return id;
      },
      async updateScrapbook(id, patch) {
        await updateDoc(bookRef(id), clean({ ...patch, updatedAt: Date.now() }));
      },
      async deleteScrapbook(id) {
        await deleteDoc(bookRef(id)); // items stay in the library
      },
      async addToScrapbook(bookId, item, chapterId) {
        await writeBook(addItemToBook(findBook(bookId), item, chapterId, itemsById));
      },
      async addManyToScrapbook(bookId, list, chapterId, opts) {
        // one write for the whole batch (sequential single writes would each start from the old pages)
        let b = findBook(bookId);
        if (opts?.pageIndex !== undefined) b = addItemsToPage(b, list, opts.pageIndex, chapterId, itemsById);
        else for (const it of list) b = addItemToBook(b, it, chapterId, itemsById, opts?.perPage);
        await writeBook(b);
      },
      async addChapter(bookId, title) {
        const b = findBook(bookId);
        const ch = newChapter(b, title);
        await updateDoc(bookRef(bookId), { chapters: [...b.chapters, ch], updatedAt: Date.now() });
        return ch.id;
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tabsReady, itemsReady, booksReady, error, tabs, items, itemsById, scrapbooks],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}
