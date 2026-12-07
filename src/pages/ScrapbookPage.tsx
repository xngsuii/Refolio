import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import AddItemsPicker from '../components/AddItemsPicker';
import BinderRing from '../components/BinderRing';
import { useDialog } from '../components/Dialog';
import ItemDetail from '../components/ItemDetail';
import PageView from '../components/PageView';
import { newId } from '../lib/images';
import { autoLayout, makeElement } from '../lib/layout';
import { bookPath } from '../lib/paths';
import type { ElementKind, Item, Page, PageElement, Paper } from '../lib/types';
import { useData } from '../state/data';
import './ScrapbookPage.css';

const pad = (n: number) => String(n).padStart(2, '0');
const FLIP_MS = 650; // keep in step with the sb-leaf animation in ScrapbookPage.css

const TOOLS: { kind: Exclude<ElementKind, 'item'>; label: string }[] = [
  { kind: 'text', label: 'T TEXT' },
  { kind: 'line', label: '╱ LINE' },
  { kind: 'postit', label: '▢ POST-IT' },
  { kind: 'label', label: '▬ LABEL' },
];
const PAPERS: { id: Paper; label: string }[] = [
  { id: 'plain', label: 'PLAIN' },
  { id: 'dot', label: 'DOT' },
  { id: 'grid', label: 'GRID' },
  { id: 'graph', label: 'GRAPH' },
  { id: 'lined', label: 'LINED' },
  { id: 'kraft', label: 'KRAFT' },
  { id: 'tracing', label: 'TRACING' },
];
const INK_COLORS =['#1A1A1A', '#2B3BFF', '#60646C', '#D9622B'];
const PAPER_COLORS = ['#F5ECB0', '#CFE3F7', '#F3D9C4', '#DDE8CF', '#EAD7F0', '#FFFFFF'];

function useSinglePage() {
  const q = '(max-width: 760px)';
  const [single, setSingle] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setSingle(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return single;
}

/** Old links (/s/{id}) → the modal on top of the book's tab. */
export function LegacyBookRedirect() {
  const { bookId } = useParams();
  const { scrapbooks, ready } = useData();
  const book = scrapbooks.find((b) => b.id === bookId);
  if (book) return <Navigate to={bookPath(book)} replace />;
  return ready ? <Navigate to="/" replace /> : null;
}

/** The open binder, shown as a modal over its tab (TabPage renders it when the URL has /s/{book}). */
export default function ScrapbookPage() {
  const { bookId, itemId } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const dialog = useDialog();
  const { scrapbooks, tabs, itemsById, ready, updateScrapbook, addChapter } = useData();
  const single = useSinglePage();
  const per = single ? 1 : 2;
  const touchX = useRef<number | null>(null);
  /** false = closed · { place } = open, pre-set to that page index (undefined = auto) */
  const [picking, setPicking] = useState<false | { place?: number }>(false);
  const [notice, setNotice] = useState('');
  /** page count before an "auto" add: once the book has grown past it, jump to the last spread */
  const [jumpFrom, setJumpFrom] = useState<number | null>(null);

  // ── edit mode state ──
  const [draft, setDraft] = useState<Page[] | null>(null);
  const editing = draft !== null;
  const [selected, setSelected] = useState<string | null>(null);
  const [textEdit, setTextEdit] = useState<string | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [saving, setSaving] = useState(false);

  const book = scrapbooks.find((b) => b.id === bookId);
  const pages = draft ?? book?.pages ?? [];
  const usedSpreads = Math.ceil(pages.length / per);
  const spreads = pages.length ? usedSpreads + 1 : 1; // + one blank spread at the end
  const spread = Math.min(Math.max(0, Number(params.get('p')) || 0), spreads - 1);
  const first = spread * per;
  const closeTo = book ? `/t/${book.tabId}` : '/';
  const dirty = editing && book ? JSON.stringify(draft) !== JSON.stringify(book.pages) : false;

  // page turn animation: remember which spread we came from for one flip
  const [flip, setFlip] = useState<{ dir: 1 | -1; from: number; id: number } | null>(null);
  useEffect(() => {
    if (!flip) return;
    const t = setTimeout(() => setFlip(null), FLIP_MS + 40);
    return () => clearTimeout(t);
  }, [flip]);

  const go = useCallback(
    (n: number) => {
      const s = Math.min(Math.max(0, n), spreads - 1);
      if (s === spread) return;
      if (!editing && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        setFlip({ dir: s > spread ? 1 : -1, from: spread, id: Date.now() });
      }
      setParams(s ? { p: String(s) } : {}, { replace: true });
    },
    [spreads, spread, editing, setParams],
  );

  // keep the "active" page (where new elements go) on the visible spread
  useEffect(() => {
    if (activeIdx < first || activeIdx >= first + per) setActiveIdx(first);
  }, [first, per]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (jumpFrom === null || pages.length <= jumpFrom) return;
    setJumpFrom(null);
    go(Math.max(0, usedSpreads - 1)); // the last spread that has pages, not the blank one
  }, [pages.length, jumpFrom]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  /* ── draft helpers ─────────────────────────────────────── */

  const findSel = (pg: Page[] = pages) => {
    for (const p of pg) {
      const el = p.elements.find((e) => e.id === selected);
      if (el) return { page: p, el };
    }
    return null;
  };
  const sel = editing ? findSel() : null;

  function mutatePage(pageId: string, fn: (p: Page) => Page) {
    setDraft((d) => (d ? d.map((p) => (p.id === pageId ? fn(p) : p)) : d));
  }

  function patchEl(elId: string, patch: Partial<PageElement>) {
    setDraft((d) =>
      d
        ? d.map((p) =>
            p.elements.some((e) => e.id === elId)
              ? { ...p, manual: true, elements: p.elements.map((e) => (e.id === elId ? { ...e, ...patch } : e)) }
              : p,
          )
        : d,
    );
  }

  /** edit mode: clicking a blank page (past the end) creates it, and any blank pages before it */
  function ensurePage(idx: number) {
    setDraft((d) => {
      if (!d || d[idx]) return d;
      const n = [...d];
      while (n.length <= idx) n.push({ id: newId('pg'), chapterId: n[n.length - 1]?.chapterId ?? null, manual: true, elements: [] });
      return n;
    });
  }

  /** after a drag: an element whose middle ended up over the other page of the spread moves onto that page */
  function settleAcross(elId: string) {
    if (per !== 2) return;
    setDraft((d) => {
      if (!d) return d;
      const from = d.findIndex((p) => p.elements.some((e) => e.id === elId));
      if (from !== first && from !== first + 1) return d;
      const el = d[from].elements.find((e) => e.id === elId)!;
      const cx = el.kind === 'line' ? (el.x + (el.x2 ?? el.x)) / 2 : el.x + el.w / 2;
      const to = from === first && cx > 100 ? first + 1 : from === first + 1 && cx < 0 ? first : -1;
      if (to < 0) return d;
      const shift = to > from ? -100 : 100;
      const n = [...d];
      while (n.length <= to) n.push({ id: newId('pg'), chapterId: n[from].chapterId, manual: true, elements: [] });
      const z = Math.max(0, ...n[to].elements.map((e) => e.z)) + 1;
      const moved = { ...el, x: el.x + shift, z, ...(el.kind === 'line' ? { x2: (el.x2 ?? 0) + shift } : {}) };
      n[from] = { ...n[from], manual: true, elements: n[from].elements.filter((e) => e.id !== elId) };
      n[to] = { ...n[to], manual: true, elements: [...n[to].elements, moved] };
      return n;
    });
  }

  function startEdit() {
    if (!book) return;
    const copy: Page[] = JSON.parse(JSON.stringify(book.pages));
    if (!copy.length) copy.push({ id: newId('pg'), chapterId: null, manual: true, elements: [] });
    setDraft(copy);
    setActiveIdx(first);
    setSelected(null);
  }

  async function cancelEdit() {
    if (dirty && !(await dialog.confirm({ title: 'Discard changes?', message: 'Everything you moved or added since you started editing is lost.', confirmText: 'DISCARD', danger: true }))) return;
    setDraft(null);
    setSelected(null);
    setTextEdit(null);
  }

  async function saveEdit() {
    if (!book || !draft) return;
    setSaving(true);
    try {
      await updateScrapbook(book.id, { pages: draft });
      setDraft(null);
      setSelected(null);
      setTextEdit(null);
      setNotice('Saved.');
    } catch (e) {
      await dialog.notify({ title: "Couldn't save", message: (e as Error).message });
    } finally {
      setSaving(false);
    }
  }

  function addElement(kind: Exclude<ElementKind, 'item'>) {
    const page = pages[activeIdx] ?? pages[first];
    if (!page) return;
    const z = Math.max(0, ...page.elements.map((e) => e.z)) + 1;
    const base = makeElement(kind, z);
    // stagger new things so they don't all stack on the same spot
    const shift = ((page.elements.length % 5) - 2) * 6;
    const el = { ...base, x: base.x + shift, y: base.y + shift, ...(kind === 'line' ? { x2: (base.x2 ?? 0) + shift, y2: (base.y2 ?? 0) + shift } : {}) };
    mutatePage(page.id, (p) => ({ ...p, manual: true, elements: [...p.elements, el] }));
    setSelected(el.id);
    if (kind !== 'line' && kind !== 'tape') setTextEdit(el.id);
  }

  function removeSelected() {
    if (!sel) return;
    mutatePage(sel.page.id, (p) => ({ ...p, manual: true, elements: p.elements.filter((e) => e.id !== sel.el.id) }));
    setSelected(null);
  }

  function restack(dir: 1 | -1) {
    if (!sel) return;
    const zs = sel.page.elements.map((e) => e.z);
    patchEl(sel.el.id, { z: dir > 0 ? Math.max(...zs) + 1 : Math.min(...zs) - 1 });
  }

  function relayoutActive() {
    const page = pages[activeIdx];
    if (!page) return;
    mutatePage(page.id, (p) => ({ ...autoLayout(p, itemsById), manual: false }));
  }

  function addPage() {
    const at = Math.min(activeIdx, pages.length - 1);
    const chapterId = pages[at]?.chapterId ?? null;
    const np: Page = { id: newId('pg'), chapterId, manual: true, elements: [] };
    setDraft((d) => (d ? [...d.slice(0, at + 1), np, ...d.slice(at + 1)] : d));
    const idx = at + 1;
    setActiveIdx(idx);
    go(Math.floor(idx / per));
  }

  async function deletePage() {
    const page = pages[activeIdx];
    if (!page) return;
    if (page.elements.length && !(await dialog.confirm({ title: 'Delete this page?', message: `It has ${page.elements.length} thing${page.elements.length === 1 ? '' : 's'} on it. Images stay in the library.`, confirmText: 'DELETE PAGE', danger: true }))) return;
    setDraft((d) => (d ? d.filter((p) => p.id !== page.id) : d));
    setSelected(null);
    setActiveIdx(Math.max(0, activeIdx - 1));
  }

  function movePage(dir: 1 | -1) {
    const to = activeIdx + dir;
    if (to < 0 || to >= pages.length) return;
    setDraft((d) => {
      if (!d) return d;
      const n = [...d];
      [n[activeIdx], n[to]] = [n[to], n[activeIdx]];
      return n;
    });
    setActiveIdx(to);
    go(Math.floor(to / per));
  }

  function setPageChapter(chapterId: string) {
    const page = pages[activeIdx];
    if (page) mutatePage(page.id, (p) => ({ ...p, chapterId: chapterId || null }));
  }

  /* ── keyboard ──────────────────────────────────────────── */

  useEffect(() => {
    if (itemId || picking) return; // the detail view / picker own the keys while open
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof Element && e.target.closest('input, textarea, select, .dlg')) return;
      if (editing && sel) {
        const step = e.shiftKey ? 2 : 0.5;
        const nudge: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
        if (nudge[e.key]) {
          e.preventDefault();
          const [dx, dy] = nudge[e.key];
          const s = sel.el;
          patchEl(s.id, { x: s.x + dx, y: s.y + dy, ...(s.kind === 'line' ? { x2: (s.x2 ?? 0) + dx, y2: (s.y2 ?? 0) + dy } : {}) });
          return;
        }
        if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault();
          removeSelected();
          return;
        }
        if (e.key === 'Escape') {
          setSelected(null);
          return;
        }
      }
      if (e.key === 'ArrowRight') go(spread + 1);
      if (e.key === 'ArrowLeft') go(spread - 1);
      if (e.key === 'Escape' && !editing) navigate(closeTo);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const orderedItems = useMemo(() => {
    const out: Item[] = [];
    const seen = new Set<string>();
    for (const p of pages)
      for (const e of p.elements) {
        const it = e.kind === 'item' && e.itemId ? itemsById.get(e.itemId) : undefined;
        if (it && !seen.has(it.id)) {
          seen.add(it.id);
          out.push(it);
        }
      }
    return out;
  }, [pages, itemsById]);

  if (!book) {
    return (
      <div className="sb">
        <p className="mono sb__missing">
          {ready ? (
            <>
              This scrapbook doesn't exist (it may have been deleted). <Link to={closeTo}>Close</Link>
            </>
          ) : (
            'LOADING…'
          )}
        </p>
      </div>
    );
  }

  const tab = tabs.find((t) => t.id === book.tabId);
  const left = pages[first];
  const right = per === 2 ? pages[first + 1] : undefined;
  const shownChapterId = (right ?? left)?.chapterId ?? null;
  const shownChapter = book.chapters.find((c) => c.id === shownChapterId);
  const firstPageOf = (chId: string) => pages.findIndex((p) => p.chapterId === chId);
  const activePage = pages[activeIdx];

  const pageLabel = pages.length
    ? `P. ${pad(first + 1)}${per === 2 ? `–${pad(first + 2)}` : ''} / ${pad(pages.length)}${first >= pages.length ? ' · BLANK' : ''}`
    : 'NO PAGES YET';

  async function onAddChapter() {
    const title = await dialog.ask({ title: 'New chapter', label: `IN “${book!.title.toUpperCase()}”`, placeholder: 'Bauhaus', confirmText: 'CREATE', note: 'A chapter is a divider: it gets its own colored index tab on the edge of the pages.' });
    if (!title) return;
    await addChapter(book!.id, title);
    setNotice(`Chapter “${title}” added. Pick it when you add images.`);
  }

  const itemHref = (id: string) => `${bookPath(book)}/i/${id}${spread ? `?p=${spread}` : ''}`;
  const detailItem = itemId ? itemsById.get(itemId) : undefined;
  const detailTab = detailItem ? tabs.find((t) => t.id === detailItem.tabId) : undefined;
  const here = `${bookPath(book)}${spread ? `?p=${spread}` : ''}`;

  const pageProps = (idx: number, side: 'left' | 'right') => ({
    page: pages[idx],
    side,
    hrefFor: itemHref,
    editing,
    active: editing && idx === activeIdx,
    selectedId: selected,
    textEditId: textEdit,
    onSelect: setSelected,
    onActivate: () => {
      if (!pages[idx]) ensurePage(idx);
      setActiveIdx(idx);
    },
    onChange: patchEl,
    onDragEnd: settleAcross,
    onTextEdit: setTextEdit,
    onAddHere: () => setPicking({ place: idx }),
  });

  /**
   * The turning leaf. Underneath, the new spread is already in place.
   * Forward: the old right page lifts off the spine and swings left; its back is the new left page.
   * (The old left page stays on top of the new one until the leaf lands on it.) Backward is the mirror.
   */
  function pageTurn() {
    if (!flip) return null;
    const ff = flip.from * per;
    const view = (idx: number, side: 'left' | 'right') => <PageView page={pages[idx]} side={side} hrefFor={itemHref} />;
    if (single) {
      return flip.dir > 0 ? (
        <div key={flip.id} className="sb-leaf sb-leaf--single-fwd" aria-hidden="true" inert>
          <div className="sb-leaf__face">{view(ff, 'left')}</div>
        </div>
      ) : (
        <>
          <div className="sb-flip-under sb-flip-under--full" aria-hidden="true" inert>
            {view(ff, 'left')}
          </div>
          <div key={flip.id} className="sb-leaf sb-leaf--single-back" aria-hidden="true" inert>
            <div className="sb-leaf__face">{view(first, 'left')}</div>
          </div>
        </>
      );
    }
    const fwd = flip.dir > 0;
    return (
      <>
        <div className={`sb-flip-under sb-flip-under--${fwd ? 'left' : 'right'}`} aria-hidden="true" inert>
          {fwd ? view(ff, 'left') : view(ff + 1, 'right')}
        </div>
        <div key={flip.id} className={`sb-leaf sb-leaf--${fwd ? 'fwd' : 'back'}`} aria-hidden="true" inert>
          <div className="sb-leaf__face">{fwd ? view(ff + 1, 'right') : view(ff, 'left')}</div>
          <div className="sb-leaf__face sb-leaf__face--back">{fwd ? view(first, 'left') : view(first + 1, 'right')}</div>
        </div>
      </>
    );
  }

  const selKind = sel?.el.kind;
  const colorChoices = selKind === 'text' || selKind === 'line' ? INK_COLORS : selKind === 'postit' || selKind === 'tape' || selKind === 'index' ? PAPER_COLORS : [];

  return (
    <div
      className={`sb ${editing ? 'is-editing' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sb-title"
      onMouseDown={(e) => !editing && e.target === e.currentTarget && navigate(closeTo)}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current === null || editing) return;
        const dx = touchX.current - e.changedTouches[0].clientX;
        if (Math.abs(dx) > 50) go(spread + (dx > 0 ? 1 : -1));
        touchX.current = null;
      }}
    >
      {/* title bar + (edit mode) toolbar share one column, so their left and right edges line up */}
      <div className="sb__head">
      <div className="sb__bar">
        <div>
          <p className="mono sb__path">
            {(tab?.name ?? '').toUpperCase()} / SCRAPBOOK · {book.chapters.length} CHAPTER{book.chapters.length === 1 ? '' : 'S'} · {pages.length} P.
            {editing && <span className="sb__editing"> · EDITING{dirty ? ' · UNSAVED' : ''}</span>}
          </p>
          <h1 id="sb-title" className="sb__title">
            <button
              type="button"
              className="sb__rename"
              title="Click to rename"
              aria-label={`Rename scrapbook ${book.title}`}
              onClick={async () => {
                const title = await dialog.ask({ title: 'Rename scrapbook', label: 'TITLE', initial: book.title, confirmText: 'RENAME' });
                if (title?.trim()) updateScrapbook(book.id, { title: title.trim() });
              }}
            >
              {book.title}
              <span className="sb__rename-hint mono" aria-hidden="true">✎ RENAME</span>
            </button>
          </h1>
        </div>
        {!editing ? (
          <div className="sb__actions mono">
            <button type="button" className="btn btn--accent" onClick={() => setPicking({})}>
              + ADD IMAGES
            </button>
            {!single && (
              <button type="button" className="btn" onClick={startEdit}>
                ✎ EDIT
              </button>
            )}
            <button type="button" className="btn" onClick={onAddChapter}>
              + CHAPTER
            </button>
            <button type="button" className={`btn ${book.pinned ? 'btn--accent' : ''}`} onClick={() => updateScrapbook(book.id, { pinned: !book.pinned })} aria-pressed={book.pinned}>
              {book.pinned ? 'PINNED ●' : 'PIN'}
            </button>
            <Link to={closeTo} className="sb__close" aria-label="Close scrapbook">
              ×
            </Link>
          </div>
        ) : (
          <div className="sb__actions mono">
            <button type="button" className="btn" onClick={cancelEdit}>
              CANCEL
            </button>
            <button type="button" className="btn btn--accent" onClick={saveEdit} disabled={saving}>
              {saving ? 'SAVING…' : 'SAVE'}
            </button>
          </div>
        )}
      </div>

      {editing && (
        <div className="sb-tools mono" role="toolbar" aria-label="Edit tools">
          <div className="sb-tools__row">
            <span className="sb-tools__label">ADD</span>
            {TOOLS.map((t) => (
              <button key={t.kind} type="button" className="sb-tool" onClick={() => addElement(t.kind)}>
                {t.label}
              </button>
            ))}
            <span className="sb-tools__sep" />
            <span className="sb-tools__label">PAGE {pad(activeIdx + 1)}</span>
            <button type="button" className="sb-tool" onClick={relayoutActive} title="Re-arrange the images on this page automatically">
              ↻ AUTO LAYOUT
            </button>
            <button type="button" className="sb-tool" onClick={addPage}>
              + PAGE
            </button>
            <button type="button" className="sb-tool" onClick={() => movePage(-1)} disabled={activeIdx === 0} aria-label="Move page earlier">
              ← MOVE
            </button>
            <button type="button" className="sb-tool" onClick={() => movePage(1)} disabled={activeIdx >= pages.length - 1} aria-label="Move page later">
              MOVE →
            </button>
            {book.chapters.length > 0 && (
              <select className="sb-tool sb-tool--select" value={activePage?.chapterId ?? ''} onChange={(e) => setPageChapter(e.target.value)} aria-label="Chapter of this page">
                <option value="">NO CHAPTER</option>
                {book.chapters.map((c) => (
                  <option key={c.id} value={c.id}>
                    CH. {c.title.toUpperCase()}
                  </option>
                ))}
              </select>
            )}
            <select
              className="sb-tool sb-tool--select"
              value={activePage?.paper ?? ''}
              onChange={(e) => activePage && mutatePage(activePage.id, (p) => ({ ...p, paper: (e.target.value || undefined) as Paper | undefined }))}
              disabled={!activePage}
              aria-label="Paper of this page"
            >
              <option value="">PAPER · DEFAULT</option>
              {PAPERS.map((p) => (
                <option key={p.id} value={p.id}>
                  PAPER · {p.label}
                </option>
              ))}
            </select>
            <button type="button" className="sb-tool sb-tool--danger" onClick={deletePage} disabled={!activePage}>
              DELETE PAGE
            </button>
          </div>

          <div className="sb-tools__row sb-tools__row--sel">
            {sel ? (
              <>
                <span className="sb-tools__label">SELECTED · {sel.el.kind === 'item' ? 'IMAGE' : sel.el.kind.toUpperCase()}</span>
                {colorChoices.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`sb-swatch ${sel.el.color === c ? 'is-on' : ''}`}
                    style={{ background: c }}
                    onClick={() => patchEl(sel.el.id, { color: c })}
                    aria-label={`Color ${c}`}
                  />
                ))}
                {selKind === 'text' && (
                  <>
                    <button type="button" className="sb-tool" onClick={() => patchEl(sel.el.id, { size: Math.max(2, (sel.el.size ?? 5) - 1) })} aria-label="Smaller text">
                      A−
                    </button>
                    <button type="button" className="sb-tool" onClick={() => patchEl(sel.el.id, { size: Math.min(24, (sel.el.size ?? 5) + 1) })} aria-label="Bigger text">
                      A+
                    </button>
                  </>
                )}
                {(selKind === 'text' || selKind === 'postit' || selKind === 'label' || selKind === 'index') && (
                  <button type="button" className="sb-tool" onClick={() => setTextEdit(sel.el.id)}>
                    EDIT TEXT
                  </button>
                )}
                <button type="button" className="sb-tool" onClick={() => patchEl(sel.el.id, { rotation: 0 })}>
                  ↺ 0°
                </button>
                <button type="button" className="sb-tool" onClick={() => restack(1)}>
                  FRONT
                </button>
                <button type="button" className="sb-tool" onClick={() => restack(-1)}>
                  BACK
                </button>
                <button type="button" className="sb-tool sb-tool--danger" onClick={removeSelected}>
                  {sel.el.kind === 'item' ? 'REMOVE FROM PAGE' : 'REMOVE'}
                </button>
              </>
            ) : (
              <span className="sb-tools__hint">
                Click a page to choose where new things go · drag to move · corner square resizes · round handle rotates · double-click to type · Delete removes · arrows nudge
              </span>
            )}
          </div>
        </div>
      )}
      </div>

      <div className={`sb__spread ${single ? 'is-single' : ''}`}>
        {pages.length === 0 ? (
          <div className="sb-page sb-page--left sb__empty">
            <p className="mono">EMPTY SCRAPBOOK</p>
            <p>Add images from {tab?.name ?? 'this tab'} — they lay themselves out on the pages automatically.</p>
            <button type="button" className="label-link sb__empty-btn" onClick={() => setPicking({})}>
              (+) Add images →
            </button>
          </div>
        ) : (
          <>
            <PageView {...pageProps(first, 'left')} />
            {!single && <PageView {...pageProps(first + 1, 'right')} />}
          </>
        )}

        {flip && pages.length > 0 && pageTurn()}

        {!single && pages.length > 0 && (
          <span className="sb__rings" aria-hidden="true">
            <BinderRing />
            <BinderRing />
            <BinderRing />
          </span>
        )}

        {book.chapters.length > 0 && (
          <nav className="sb__chapters mono" aria-label="Chapters">
            {book.chapters.map((c) => {
              const at = firstPageOf(c.id);
              const current = c.id === shownChapterId;
              return (
                <button
                  key={c.id}
                  type="button"
                  className={`sb__chapter ${current ? 'is-current' : ''} ${at < 0 ? 'is-empty' : ''}`}
                  style={{ background: c.color }}
                  onClick={() => at >= 0 && go(Math.floor(at / per))}
                  aria-current={current ? 'true' : undefined}
                  title={at < 0 ? 'No pages in this chapter yet' : `Go to ${c.title}`}
                >
                  {c.title.toUpperCase()}
                </button>
              );
            })}
          </nav>
        )}
      </div>

      <div className="sb__foot mono">
        <button type="button" className="sb__arrow" onClick={() => go(spread - 1)} disabled={spread === 0} aria-label="Previous pages">
          ←
        </button>
        <span>
          {pageLabel}
          {shownChapter ? ` · ${shownChapter.title.toUpperCase()}` : ''} · {single ? 'SWIPE' : '← → KEYS'}
        </span>
        <button type="button" className="sb__arrow" onClick={() => go(spread + 1)} disabled={spread >= spreads - 1} aria-label="Next pages">
          →
        </button>
      </div>

      {notice && (
        <p className="sb__notice mono" role="status">
          {notice}
        </p>
      )}

      {picking && (
        <AddItemsPicker
          book={book}
          targets={Array.from({ length: per }, (_, k) => first + k).map((i) => ({
            index: i,
            label: `PAGE ${pad(i + 1)}${per === 2 ? (i === first ? ' (LEFT)' : ' (RIGHT)') : ''}${i >= pages.length ? ' · NEW' : ''}`,
          }))}
          initialPlace={picking.place}
          onClose={() => setPicking(false)}
          onAdded={(n, pageIndex) => {
            setPicking(false);
            setNotice(`${n} image${n === 1 ? '' : 's'} added.`);
            if (pageIndex === undefined) setJumpFrom(book.pages.length); // once the new pages arrive, show the last spread
          }}
        />
      )}

      {detailItem && detailTab && <ItemDetail item={detailItem} list={orderedItems} tab={detailTab} hrefFor={(i) => itemHref(i.id)} closeHref={here} />}
    </div>
  );
}
