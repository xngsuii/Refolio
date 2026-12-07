import { useCallback, useMemo } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import ItemDetail from '../components/ItemDetail';
import Masonry from '../components/Masonry';
import Tile from '../components/Tile';
import { parseQuery, searchItems, topTags } from '../lib/search';
import type { Item } from '../lib/types';
import { useData } from '../state/data';
import './SearchPage.css';

// Quick color picks (plus a free color picker)
const PALETTE = ['#E5322D', '#F08A24', '#F2C94C', '#6FBF4A', '#1F9E89', '#2B3BFF', '#7B4FE0', '#E46AA6', '#8B5A2B', '#F4EFE6', '#9AA0A6', '#1A1A1A'];

export default function SearchPage() {
  const { items, tabs, ready } = useData();
  const { itemId } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();

  const q = params.get('q') ?? '';
  const color = (params.get('color') ?? '').replace('#', '').toUpperCase();
  const tabId = params.get('tab') ?? '';

  const results = useMemo(() => searchItems(items, tabs, { q, color, tabId }), [items, tabs, q, color, tabId]);
  const pool = useMemo(() => (tabId ? items.filter((i) => i.tabId === tabId) : items), [items, tabId]);
  const tags = useMemo(() => topTags(pool), [pool]);
  const activeTags = parseQuery(q).tags;
  const ratio = useCallback((i: Item) => (i.width ? i.height / i.width : 1), []);

  const qs = params.toString();
  const hrefFor = useCallback((i: Item) => `/search/i/${i.id}${qs ? `?${qs}` : ''}`, [qs]);
  const closeHref = `/search${qs ? `?${qs}` : ''}`;

  function set(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  function toggleTag(t: string) {
    const parts = q.split(/\s+/).filter(Boolean);
    const has = parts.some((p) => p.toLowerCase() === `#${t}`);
    const next = has ? parts.filter((p) => p.toLowerCase() !== `#${t}`) : [...parts, `#${t}`];
    set('q', next.join(' '));
  }

  const nothingAsked = !q && !color;
  const current = itemId ? items.find((i) => i.id === itemId) : undefined;
  const currentTab = current ? tabs.find((t) => t.id === current.tabId) : undefined;

  return (
    <div className="search">
      <div className="search__head">
        <h1 className="outline-title search__title">SEARCH</h1>
        <p className="mono search__count">
          {nothingAsked ? 'TYPE IN THE BOX ABOVE · PICK A TAG OR A COLOR' : `${results.length} RESULT${results.length === 1 ? '' : 'S'}`}
          {q && <> · “{q}”</>}
        </p>
      </div>

      {/* phones only: the header search box is hidden there */}
      <input
        className="search__mobilebox mono"
        type="search"
        placeholder="search · #tag"
        aria-label="Search"
        value={q}
        onChange={(e) => set('q', e.target.value)}
      />

      <div className="search__filters mono">
        <div className="search__row">
          <span className="search__label">TAB</span>
          <button type="button" className={`chip ${!tabId ? 'chip--active' : ''}`} onClick={() => set('tab', '')}>
            ALL
          </button>
          {tabs.map((t) => (
            <button key={t.id} type="button" className={`chip ${tabId === t.id ? 'chip--active' : ''}`} onClick={() => set('tab', t.id)}>
              {t.name.toUpperCase()}
            </button>
          ))}
        </div>

        <div className="search__row">
          <span className="search__label">COLOR</span>
          {PALETTE.map((c) => {
            const on = color === c.slice(1);
            return (
              <button
                key={c}
                type="button"
                className={`search__swatch ${on ? 'is-on' : ''}`}
                style={{ background: c }}
                aria-label={`Color ${c}`}
                aria-pressed={on}
                onClick={() => set('color', on ? '' : c.slice(1))}
              />
            );
          })}
          <label className="search__picker" title="Pick any color">
            <input
              type="color"
              value={color ? `#${color}` : '#2b3bff'}
              onChange={(e) => set('color', e.target.value.slice(1).toUpperCase())}
              aria-label="Pick any color"
            />
            <span>CUSTOM</span>
          </label>
          {color && (
            <>
              <span className="search__current">
                <span style={{ background: `#${color}` }} />#{color}
              </span>
              <button type="button" className="search__clear" onClick={() => set('color', '')}>
                CLEAR
              </button>
            </>
          )}
        </div>

        {tags.length > 0 && (
          <div className="search__row">
            <span className="search__label">TAGS</span>
            {tags.map(([t, n]) => (
              <button key={t} type="button" className={`chip ${activeTags.includes(t) ? 'chip--active' : ''}`} onClick={() => toggleTag(t)}>
                #{t} <span className="search__n">{n}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {!ready && !items.length ? (
        <p className="mono">LOADING…</p>
      ) : nothingAsked ? (
        <p className="search__hint">
          Words search titles, memos, sources and tags. <code>#tag</code> matches tags. A color finds items with a similar extracted color.
        </p>
      ) : results.length === 0 ? (
        <div className="search__empty">
          <p>No matches. Try fewer words, another tab, or a nearby color.</p>
          <button type="button" className="label-link search__reset" onClick={() => navigate('/search', { replace: true })}>
            Clear search
          </button>
        </div>
      ) : (
        <Masonry
          items={results}
          ratio={ratio}
          getKey={(i) => i.id}
          render={(i) => <Tile item={i} to={hrefFor(i)} label={tabs.find((t) => t.id === i.tabId)?.name.toUpperCase()} />}
        />
      )}

      {current && currentTab && (
        <ItemDetail item={current} list={results.some((r) => r.id === current.id) ? results : [current]} tab={currentTab} hrefFor={hrefFor} closeHref={closeHref} />
      )}
      {itemId && !current && ready && (
        <p className="search__hint" role="status">
          That item no longer exists. <Link to={closeHref}>Back to results</Link>
        </p>
      )}
    </div>
  );
}
