import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { itemIdsIn } from '../lib/layout';
import { formatTags, parseTags } from '../lib/tags';
import AddToScrapbook from './AddToScrapbook';
import { useDialog } from './Dialog';
import { bookPath } from '../lib/paths';
import type { Item, Tab } from '../lib/types';
import { useData } from '../state/data';
import Thumb from './Thumb';
import TagInput from './TagInput';
import './ItemDetail.css';

type Props = {
  item: Item;
  /** the list the item was opened from, for prev / next */
  list: Item[];
  tab: Tab;
  hrefFor: (i: Item) => string;
  closeHref: string;
};

const fmtDate = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
};
const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);

export default function ItemDetail({ item, list, tab, hrefFor, closeHref }: Props) {
  const { tabs, scrapbooks, updateItem, deleteItem } = useData();
  const dialog = useDialog();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState('');
  const inBooks = scrapbooks.filter((b) => itemIdsIn(b).has(item.id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const idx = list.findIndex((i) => i.id === item.id);
  const prev = idx > 0 ? list[idx - 1] : undefined;
  const next = idx >= 0 && idx < list.length - 1 ? list[idx + 1] : undefined;
  const sub = tab.subs.find((s) => s.id === item.subId);

  // form state
  const [f, setF] = useState(() => toForm(item));
  useEffect(() => {
    setF(toForm(item));
    setEditing(false);
    setError('');
  }, [item]);
  useEffect(() => {
    setAdding(false);
    setNotice('');
  }, [item.id]);
  const formTab = tabs.find((t) => t.id === f.tabId) ?? tab;

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof Element && e.target.closest('input, textarea, select')) return;
      if (e.key === 'Escape') navigate(closeHref);
      if (e.key === 'ArrowLeft' && prev) navigate(hrefFor(prev), { replace: true });
      if (e.key === 'ArrowRight' && next) navigate(hrefFor(next), { replace: true });
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [prev, next, closeHref, hrefFor, navigate]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setError('');
    const url = f.sourceUrl.trim();
    if (url && !/^https?:\/\//i.test(url)) return setError('Source URL should start with http:// or https://');
    setBusy(true);
    try {
      await updateItem(item.id, {
        title: f.title.trim(),
        note: f.note.trim(),
        sourceUrl: url,
        tags: parseTags(f.tags),
        tabId: f.tabId,
        subId: f.subId || null,
      });
      setEditing(false);
      if (f.tabId !== tab.id) navigate(`/t/${f.tabId}/i/${item.id}`, { replace: true });
    } catch (err) {
      setError((err as Error).message || 'Save failed');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    const ok = await dialog.confirm({
      title: 'Delete this image?',
      message: 'It is removed from the library and from every scrapbook page. This cannot be undone.',
      confirmText: 'DELETE',
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await deleteItem(item);
      navigate(next ? hrefFor(next) : prev ? hrefFor(prev) : closeHref, { replace: true });
    } catch (err) {
      setError((err as Error).message || 'Delete failed');
      setBusy(false);
    }
  }

  return (
    <div className="detail" role="dialog" aria-modal="true" aria-labelledby="detail-title">
      <Link to={closeHref} className="detail__scrim" aria-label="Close" tabIndex={-1} />

      {prev && (
        <Link to={hrefFor(prev)} replace className="detail__nav detail__nav--prev" aria-label="Previous item">
          ←
        </Link>
      )}
      {next && (
        <Link to={hrefFor(next)} replace className="detail__nav detail__nav--next" aria-label="Next item">
          →
        </Link>
      )}

      <section className="detail__panel">
        <div className="detail__image">
          <Thumb key={item.imageId} imageId={item.imageId} alt={item.title} lazy={false} fit="contain" style={{ width: '100%', height: '100%' }} />
        </div>

        <div className="detail__info">
          <div className="detail__top">
            <span className="mono">
              {tab.name.toUpperCase()}
              {sub ? ` / ${sub.name.toUpperCase()}` : ''} · {idx + 1} OF {list.length}
            </span>
            <Link to={closeHref} className="detail__close" aria-label="Close">
              ×
            </Link>
          </div>

          {!editing ? (
            <>
              <h1 id="detail-title" className="detail__title">
                {item.title || 'Untitled'}
              </h1>
              <dl className="detail__meta mono">
                <dt>SOURCE</dt>
                <dd>
                  {item.sourceUrl ? (
                    <a href={item.sourceUrl} target="_blank" rel="noreferrer">
                      {item.sourceUrl.replace(/^https?:\/\/(www\.)?/, '').slice(0, 48)} ↗
                    </a>
                  ) : (
                    '—'
                  )}
                </dd>
                <dt>ADDED</dt>
                <dd>{fmtDate(item.createdAt)}</dd>
                <dt>FILE</dt>
                <dd>
                  {item.type === 'gif' ? 'GIF' : 'WEBP'} · {item.width}×{item.height} · {kb(item.bytes)}
                </dd>
              </dl>

              <div>
                <p className="detail__label mono">TAGS</p>
                <div className="detail__tags mono">
                  {item.tags.length ? (
                    item.tags.map((t) => (
                      <Link key={t} to={`/search?q=${encodeURIComponent(`#${t}`)}`} className="chip" title={`Search #${t}`}>
                        #{t}
                      </Link>
                    ))
                  ) : (
                    <span className="detail__none">No tags</span>
                  )}
                </div>
              </div>

              {item.note && (
                <div>
                  <p className="detail__label mono">MEMO</p>
                  <p className="detail__note">{item.note}</p>
                </div>
              )}

              <div>
                <p className="detail__label mono">COLORS — CLICK TO SEARCH</p>
                <div className="detail__colors">
                  {item.colors.map((c) => (
                    <Link key={c} to={`/search?color=${c.slice(1)}`} className="detail__swatch" aria-label={`Search color ${c}`}>
                      <span style={{ background: c }} />
                      <span className="mono">{c}</span>
                    </Link>
                  ))}
                </div>
              </div>

              <div>
                <p className="detail__label mono">IN SCRAPBOOKS</p>
                <p className="detail__books mono">
                  {inBooks.length
                    ? inBooks.map((b, i) => (
                        <span key={b.id}>
                          {i > 0 && ' · '}
                          <Link to={bookPath(b)}>{b.title}</Link>
                        </span>
                      ))
                    : '—'}
                </p>
              </div>

              {adding && (
                <AddToScrapbook
                  item={item}
                  onDone={(msg) => {
                    setAdding(false);
                    setNotice(msg);
                  }}
                />
              )}
              {notice && (
                <p className="detail__notice" role="status">
                  {notice}
                </p>
              )}

              {error && (
                <p className="detail__error" role="alert">
                  {error}
                </p>
              )}

              <div className="detail__actions">
                {!adding && (
                  <button
                    type="button"
                    className="btn btn--accent mono"
                    onClick={() => {
                      setNotice('');
                      setAdding(true);
                    }}
                  >
                    + ADD TO SCRAPBOOK
                  </button>
                )}
                <button type="button" className="btn mono" onClick={() => setEditing(true)}>
                  EDIT
                </button>
                <button type="button" className="detail__delete mono" onClick={remove} disabled={busy}>
                  DELETE
                </button>
              </div>
            </>
          ) : (
            <form className="detail__form mono" onSubmit={save} noValidate>
              <label>
                TAB
                <select value={f.tabId} onChange={(e) => setF({ ...f, tabId: e.target.value, subId: '' })}>
                  {tabs.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name.toUpperCase()}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                SUB
                <select value={f.subId} onChange={(e) => setF({ ...f, subId: e.target.value })}>
                  <option value="">— NONE —</option>
                  {formTab.subs.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name.toUpperCase()}
                    </option>
                  ))}
                </select>
              </label>
              <label className="span2">
                TITLE
                <input id="detail-title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
              </label>
              <label className="span2">
                TAGS
                <TagInput value={f.tags} onChange={(v) => setF({ ...f, tags: v })} placeholder="#chrome #1970s" />
              </label>
              <label className="span2">
                SOURCE URL
                <input value={f.sourceUrl} onChange={(e) => setF({ ...f, sourceUrl: e.target.value })} placeholder="https://" />
              </label>
              <label className="span2">
                MEMO
                <textarea value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} rows={4} />
              </label>
              {error && (
                <p className="span2 detail__error" role="alert">
                  {error}
                </p>
              )}
              <div className="span2 detail__actions">
                <button type="button" className="btn mono" onClick={() => setEditing(false)}>
                  CANCEL
                </button>
                <button type="submit" className="btn btn--accent mono" disabled={busy}>
                  {busy ? 'SAVING…' : 'SAVE'}
                </button>
              </div>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}

function toForm(i: Item) {
  return {
    title: i.title,
    note: i.note,
    sourceUrl: i.sourceUrl,
    tags: formatTags(i.tags),
    tabId: i.tabId,
    subId: i.subId ?? '',
  };
}
