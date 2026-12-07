import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type MouseEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import ItemDetail from '../components/ItemDetail';
import Masonry from '../components/Masonry';
import Thumb from '../components/Thumb';
import Tile from '../components/Tile';
import ScrapbookShelf from '../components/ScrapbookShelf';
import { DELETE, useDialog } from '../components/Dialog';
import { slugify } from '../components/Header';
import type { Item, Sub } from '../lib/types';
import { useData } from '../state/data';
import { imageFilesFrom, queueFiles } from '../state/uploadQueue';
import Placeholder from './Placeholder';
import ScrapbookPage from './ScrapbookPage';
import './TabPage.css';

const domain = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

export default function TabPage() {
  const { tabId, bookId, itemId: routeItemId } = useParams();
  // inside an open scrapbook the item id belongs to the scrapbook modal, not to this feed
  const itemId = bookId ? undefined : routeItemId;
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { tabs, items, ready, saveTabs, deleteItems } = useData();
  const dialog = useDialog();
  const [dragging, setDragging] = useState(false);

  // select mode (pick several in the feed, then delete them together)
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  const lastPicked = useRef<number>(-1);
  const stopSelecting = useCallback(() => {
    setSelecting(false);
    setPicked(new Set());
    lastPicked.current = -1;
  }, []);
  useEffect(stopSelecting, [tabId, stopSelecting]); // leaving the tab ends select mode
  useEffect(() => {
    if (!selecting) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !document.querySelector('.dlg') && stopSelecting();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selecting, stopSelecting]);

  const tab = tabs.find((t) => t.id === tabId);
  const subFilter = params.get('sub') ?? '';
  const qs = subFilter ? `?sub=${subFilter}` : '';

  const inTab = useMemo(() => items.filter((i) => i.tabId === tabId), [items, tabId]);
  const shown = useMemo(() => (subFilter ? inTab.filter((i) => i.subId === subFilter) : inTab), [inTab, subFilter]);
  const ratio = useCallback((i: Item) => (i.width ? i.height / i.width : 1), []);

  if (!tab) {
    if (!ready) return <p className="mono" style={{ padding: 32 }}>LOADING…</p>;
    return <Placeholder title="Not found" note="This tab doesn't exist (it may have been deleted)." />;
  }

  const countFor = (s: Sub) => inTab.filter((i) => i.subId === s.id).length;

  async function addSub() {
    const name = await dialog.ask({ title: `New sub category`, label: `IN ${tab!.name.toUpperCase()}`, placeholder: 'Lamp', confirmText: 'CREATE' });
    if (!name) return;
    let id = slugify(name);
    while (tab!.subs.some((s) => s.id === id)) id += '-2';
    saveTabs(tabs.map((t) => (t.id === tab!.id ? { ...t, subs: [...t.subs, { id, name }] } : t)));
  }

  async function editSub(e: MouseEvent, sub: Sub) {
    e.preventDefault();
    const name = await dialog.ask({ title: 'Edit sub category', label: 'NAME', initial: sub.name, deleteLabel: 'DELETE' });
    if (name === null) return;
    let subs: Sub[];
    if (name === DELETE) {
      const n = countFor(sub);
      if (n) {
        await dialog.notify({ title: "Can't delete yet", message: `“${sub.name}” still has ${n} item${n === 1 ? '' : 's'}. Move them to another sub category first.` });
        return;
      }
      subs = tab!.subs.filter((s) => s.id !== sub.id);
      if (subFilter === sub.id) navigate(`/t/${tab!.id}`);
    } else {
      subs = tab!.subs.map((s) => (s.id === sub.id ? { ...s, name } : s));
    }
    saveTabs(tabs.map((t) => (t.id === tab!.id ? { ...t, subs } : t)));
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    const files = imageFilesFrom(e.dataTransfer);
    if (!files.length) return;
    queueFiles(files);
    navigate(`/upload?tab=${tab!.id}`);
  }

  /** click toggles; shift-click selects the whole range since the last click */
  function toggle(i: Item, e: { shiftKey: boolean }) {
    const idx = shown.findIndex((x) => x.id === i.id);
    setPicked((prev) => {
      const next = new Set(prev);
      if (e.shiftKey && lastPicked.current >= 0) {
        const [a, b] = [Math.min(idx, lastPicked.current), Math.max(idx, lastPicked.current)];
        shown.slice(a, b + 1).forEach((x) => next.add(x.id));
      } else if (next.has(i.id)) next.delete(i.id);
      else next.add(i.id);
      return next;
    });
    lastPicked.current = idx;
  }

  async function deletePicked() {
    const list = items.filter((i) => picked.has(i.id));
    if (!list.length) return;
    const ok = await dialog.confirm({
      title: `Delete ${list.length} image${list.length === 1 ? '' : 's'}?`,
      message: 'They are removed from the library and from every scrapbook page. This cannot be undone.',
      confirmText: `DELETE ${list.length}`,
      danger: true,
    });
    if (!ok) return;
    setDeleting(true);
    try {
      await deleteItems(list);
      stopSelecting();
    } catch (err) {
      await dialog.notify({ title: "Couldn't delete everything", message: (err as Error).message });
    } finally {
      setDeleting(false);
    }
  }

  const openItem = (i: Item) => `/t/${tab.id}/i/${i.id}${qs}`;
  const current = itemId ? shown.find((i) => i.id === itemId) ?? inTab.find((i) => i.id === itemId) : undefined;

  return (
    <div
      className={`tabpage ${dragging ? 'is-dragging' : ''} ${selecting ? 'is-selecting' : ''}`}
      onDragOver={(e) => {
        if (Array.from(e.dataTransfer.types).includes('Files')) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <nav className="tabpage__subs mono" aria-label="Sub categories">
        <Link to={`/t/${tab.id}`} className={`chip ${!subFilter ? 'chip--active' : ''}`}>
          ALL {inTab.length}
        </Link>
        {tab.subs.map((s) => (
          <Link
            key={s.id}
            to={`/t/${tab.id}?sub=${s.id}`}
            className={`chip ${subFilter === s.id ? 'chip--active' : ''}`}
            onContextMenu={(e) => editSub(e, s)}
            aria-label={`${s.name}, ${countFor(s)} items`}
            title="Right-click to rename or delete"
          >
            {s.name.toUpperCase()} {countFor(s)}
          </Link>
        ))}
        <button type="button" className="chip chip--add" onClick={addSub} aria-label="Add sub category">
          +
        </button>
      </nav>

      {tab.view === 'scrapbook' && <ScrapbookShelf tab={tab} />}

      <p className="section-rule mono">
        {tab.view === 'cards' ? 'SITES' : 'LIBRARY'} — {shown.length} ITEM{shown.length === 1 ? '' : 'S'}
        <span className="section-rule__end tabpage__ruleend">
          <span className="hide-sm">{tab.view === 'cards' ? 'CARD GRID' : 'MASONRY'} · NEWEST FIRST</span>
          {tab.view === 'cards' && !selecting && (
            <Link to={`/upload?tab=${tab.id}`} className="tabpage__select tabpage__add">
              + ADD SITE
            </Link>
          )}
          {shown.length > 0 &&
            (selecting ? (
              <button type="button" className="tabpage__select is-on" onClick={stopSelecting}>
                DONE
              </button>
            ) : (
              <button type="button" className="tabpage__select" onClick={() => setSelecting(true)}>
                SELECT
              </button>
            ))}
        </span>
      </p>
      {selecting && <p className="tabpage__soon">Click images to select · shift-click selects a range · Esc to stop</p>}

      {!ready && !shown.length ? (
        <p className="mono">LOADING…</p>
      ) : !shown.length ? (
        <div className="tabpage__empty">
          <p>
            {subFilter ? 'Nothing in this sub category yet.' : 'Nothing here yet.'} Drop images onto this page, paste with Ctrl+V, or
          </p>
          <Link to={`/upload?tab=${tab.id}`} className="label-link tabpage__empty-link">
            (+) Upload to {tab.name} →
          </Link>
        </div>
      ) : tab.view === 'cards' ? (
        <div className="cards">
          {shown.map((i) => (
            <article key={i.id} className="card">
              {selecting ? (
                <button
                  type="button"
                  className={`card__shot tile--selecting ${picked.has(i.id) ? 'is-selected tile' : ''}`}
                  onClick={(e) => toggle(i, e)}
                  aria-pressed={picked.has(i.id)}
                  aria-label={`${picked.has(i.id) ? 'Deselect' : 'Select'} ${i.title || 'site'}`}
                  style={{ position: 'relative' }}
                >
                  <Thumb imageId={i.thumbId} alt="" ratio={16 / 10} />
                  <span className={`tile__check ${picked.has(i.id) ? 'is-on' : ''}`} aria-hidden="true" />
                </button>
              ) : (
                <Link to={openItem(i)} className="card__shot" aria-label={`Open ${i.title || 'item'}`}>
                  <Thumb imageId={i.thumbId} alt="" ratio={16 / 10} />
                </Link>
              )}
              <div className="card__domain mono">
                {domain(i.sourceUrl) || 'NO LINK'}
                {i.subId && <span className="card__sub">{tab.subs.find((s) => s.id === i.subId)?.name.toUpperCase()}</span>}
              </div>
              <h2 className="card__title">{i.title || 'Untitled'}</h2>
              {i.note && <p className="card__note">{i.note}</p>}
              {i.sourceUrl && (
                <a href={i.sourceUrl} target="_blank" rel="noreferrer" className="mono card__visit">
                  VISIT ↗
                </a>
              )}
            </article>
          ))}
        </div>
      ) : (
        <Masonry
          items={shown}
          ratio={ratio}
          getKey={(i) => i.id}
          render={(i) => <Tile item={i} to={openItem(i)} selecting={selecting} selected={picked.has(i.id)} onToggle={(e) => toggle(i, e)} />}
        />
      )}

      {selecting && (
        <div className="selbar mono" role="toolbar" aria-label="Selection">
          <span className="selbar__count" aria-live="polite">
            {picked.size} SELECTED
          </span>
          <button type="button" className="selbar__link" onClick={() => setPicked(new Set(shown.map((i) => i.id)))}>
            SELECT ALL {shown.length}
          </button>
          <button type="button" className="selbar__link" onClick={() => setPicked(new Set())} disabled={!picked.size}>
            CLEAR
          </button>
          <button type="button" className="btn btn--danger" onClick={deletePicked} disabled={!picked.size || deleting}>
            {deleting ? 'DELETING…' : `DELETE ${picked.size || ''}`}
          </button>
          <button type="button" className="btn" onClick={stopSelecting}>
            DONE
          </button>
        </div>
      )}

      {dragging && (
        <div className="tabpage__dropzone mono" aria-hidden="true">
          DROP TO UPLOAD TO {tab.name.toUpperCase()}
        </div>
      )}

      {itemId && current && (
        <ItemDetail
          item={current}
          list={shown.some((i) => i.id === current.id) ? shown : inTab}
          tab={tab}
          hrefFor={openItem}
          closeHref={`/t/${tab.id}${qs}`}
        />
      )}
      {itemId && !current && ready && (
        <p className="mono tabpage__soon" role="status">
          That item no longer exists. <Link to={`/t/${tab.id}`}>Back to {tab.name}</Link>
        </p>
      )}

      {bookId && <ScrapbookPage />}
    </div>
  );
}
