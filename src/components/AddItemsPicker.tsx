import { useEffect, useMemo, useState } from 'react';
import { itemIdsIn } from '../lib/layout';
import type { Scrapbook } from '../lib/types';
import { useData } from '../state/data';
import Thumb from './Thumb';
import './AddItemsPicker.css';

/** Inside a scrapbook: pick images from the same tab and drop them onto the next free pages. */
type Target = { index: number; label: string };

/** targets: the pages on the spread you are looking at (`index` may be past the end = a blank page) */
export default function AddItemsPicker({
  book,
  targets = [],
  initialPlace,
  onClose,
  onAdded,
}: {
  book: Scrapbook;
  targets?: Target[];
  initialPlace?: number;
  onClose: () => void;
  onAdded: (n: number, pageIndex?: number) => void;
}) {
  const { items, tabs, addManyToScrapbook } = useData();
  const tab = tabs.find((t) => t.id === book.tabId);
  const inBook = useMemo(() => itemIdsIn(book), [book]);
  const [sub, setSub] = useState('');
  const [hideUsed, setHideUsed] = useState(true);
  const [picked, setPicked] = useState<string[]>([]);
  const [chapterId, setChapterId] = useState('');
  const [busy, setBusy] = useState(false);
  const [place, setPlace] = useState(initialPlace === undefined ? 'auto' : String(initialPlace));
  const [perPage, setPerPage] = useState(3);
  const [error, setError] = useState('');

  const pool = useMemo(
    () => items.filter((i) => i.tabId === book.tabId && (!sub || i.subId === sub) && (!hideUsed || !inBook.has(i.id))),
    [items, book.tabId, sub, hideUsed, inBook],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    }
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  async function add() {
    if (!picked.length) return setError('Pick at least one image.');
    setBusy(true);
    setError('');
    try {
      const list = picked.map((id) => items.find((i) => i.id === id)!).filter(Boolean);
      const pageIndex = place === 'auto' ? undefined : Number(place);
      await addManyToScrapbook(book.id, list, chapterId || null, { pageIndex, perPage });
      onAdded(list.length, pageIndex);
    } catch (e) {
      setError((e as Error).message || 'Could not add.');
      setBusy(false);
    }
  }

  return (
    <div className="picker" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <section className="picker__panel" role="dialog" aria-modal="true" aria-labelledby="picker-title">
        <div className="picker__top">
          <h2 id="picker-title" className="picker__title">
            Add images <span className="mono">— FROM {(tab?.name ?? '').toUpperCase()}</span>
          </h2>
          <button type="button" className="picker__close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        <div className="picker__filters mono">
          <button type="button" className={`chip ${!sub ? 'chip--active' : ''}`} onClick={() => setSub('')}>
            ALL
          </button>
          {tab?.subs.map((s) => (
            <button key={s.id} type="button" className={`chip ${sub === s.id ? 'chip--active' : ''}`} onClick={() => setSub(s.id)}>
              {s.name.toUpperCase()}
            </button>
          ))}
          <label className="picker__check">
            <input type="checkbox" checked={hideUsed} onChange={(e) => setHideUsed(e.target.checked)} />
            HIDE ONES ALREADY IN THIS BOOK
          </label>
        </div>

        <div className="picker__grid">
          {pool.length === 0 && <p className="picker__empty">No images to show. Upload to {tab?.name ?? 'this tab'} first, or show the ones already in this book.</p>}
          {pool.map((i) => {
            const n = picked.indexOf(i.id);
            return (
              <button
                key={i.id}
                type="button"
                className={`picker__item ${n >= 0 ? 'is-picked' : ''}`}
                onClick={() => toggle(i.id)}
                aria-pressed={n >= 0}
                aria-label={i.title || 'Image'}
              >
                <Thumb imageId={i.thumbId} alt="" ratio={1} />
                {n >= 0 && <span className="picker__n mono">{n + 1}</span>}
                {inBook.has(i.id) && <span className="picker__used mono">IN BOOK</span>}
              </button>
            );
          })}
        </div>

        <div className="picker__bottom mono">
          <label>
            PLACE
            <select value={place} onChange={(e) => setPlace(e.target.value)}>
              <option value="auto">AUTO · NEXT FREE PAGES</option>
              {targets.map((t) => (
                <option key={t.index} value={String(t.index)}>
                  ON {t.label}
                </option>
              ))}
            </select>
          </label>
          {place === 'auto' && (
            <label>
              PER PAGE
              <select value={perPage} onChange={(e) => setPerPage(Number(e.target.value))}>
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          )}
          {(place === 'auto' || Number(place) >= book.pages.length) && (
          <label>
            CHAPTER
            <select value={chapterId} onChange={(e) => setChapterId(e.target.value)}>
              <option value="">— NONE —</option>
              {book.chapters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
          )}
          {error && (
            <p className="picker__error" role="alert">
              {error}
            </p>
          )}
          <span className="picker__spacer" />
          <button type="button" className="btn" onClick={onClose}>
            CANCEL
          </button>
          <button type="button" className="btn btn--accent" onClick={add} disabled={busy}>
            {busy ? 'ADDING…' : `ADD ${picked.length || ''} →`}
          </button>
        </div>
      </section>
    </div>
  );
}
