import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import Thumb from '../components/Thumb';
import { Binder } from '../components/ScrapbookShelf';
import { bookPath } from '../lib/paths';
import type { Item, Scrapbook, Tab } from '../lib/types';
import { useData } from '../state/data';
import './MainPage.css';

const SLIDES = [
  { key: 'index', label: 'INDEX' },
  { key: 'pinned', label: 'PINNED' },
  { key: 'today', label: 'TODAY' },
  { key: 'recent', label: 'RECENT' },
] as const;

const pad = (n: number) => String(n).padStart(2, '0');
const LOCK_MS = 900; // one wheel gesture = one slide
const RECENT_COUNT = 6;
const INDEX_MAX = 9;

const itemPath = (i: Item) => `/t/${i.tabId}/i/${i.id}`;
const fmtDate = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
};
function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
/** small stable string hash → the same pick all day, a new one tomorrow */
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function Empty({ children, link }: { children: ReactNode; link?: { to: string; text: string } }) {
  return (
    <div className="slide__empty">
      <p className="mono">{children}</p>
      {link && (
        <Link to={link.to} className="label-link slide__empty-link">
          {link.text}
        </Link>
      )}
    </div>
  );
}

/* ── 01 INDEX: every scrapbook as a table-of-contents row ─────────── */
function IndexSlide({ books, tabs, itemCount }: { books: Scrapbook[]; tabs: Tab[]; itemCount: number }) {
  const tabName = (id: string) => tabs.find((t) => t.id === id)?.name ?? '—';
  const order = new Map(tabs.map((t, i) => [t.id, i]));
  const sorted = [...books].sort((a, b) => (order.get(a.tabId) ?? 99) - (order.get(b.tabId) ?? 99) || a.createdAt - b.createdAt);
  const firstTab = tabs.find((t) => t.view === 'scrapbook');
  return (
    <>
      <p className="mono slide__meta">
        VOL.01 — INDEX OF SCRAPBOOKS
        <br />
        {books.length} SCRAPBOOKS · {itemCount} ITEMS
      </p>
      {sorted.length ? (
        <ol className="toc">
          {sorted.slice(0, INDEX_MAX).map((b, i) => (
            <li key={b.id}>
              <Link to={bookPath(b)} className="toc__row">
                <span className="toc__num mono">{pad(i + 1)}</span>
                <span className="toc__title">{b.title}</span>
                <span className="toc__line" aria-hidden="true" />
                <span className="toc__meta mono">
                  {tabName(b.tabId).toUpperCase()} · {b.pages.length} P.
                </span>
              </Link>
            </li>
          ))}
          {sorted.length > INDEX_MAX && <li className="toc__more mono">+ {sorted.length - INDEX_MAX} MORE IN THEIR TABS</li>}
        </ol>
      ) : (
        <Empty link={firstTab && { to: `/t/${firstTab.id}`, text: '(01) Start a scrapbook in a tab →' }}>
          No scrapbooks yet. Their titles will be listed here like a table of contents.
        </Empty>
      )}
      <h1 className="outline-title slide__title">INDEX</h1>
    </>
  );
}

/* ── 02 PINNED: pinned scrapbooks as binders ───────────────────────── */
function PinnedSlide({ books, tabs }: { books: Scrapbook[]; tabs: Tab[] }) {
  const pinned = books.filter((b) => b.pinned).sort((a, b) => b.updatedAt - a.updatedAt);
  return (
    <>
      <p className="mono slide__meta">02 — PINNED SCRAPBOOKS · {pinned.length}</p>
      {pinned.length ? (
        <div className="pinned">
          {pinned.map((b) => (
            <Binder key={b.id} book={b} tabName={tabs.find((t) => t.id === b.tabId)?.name ?? ''} to={bookPath(b)} />
          ))}
        </div>
      ) : (
        <Empty>Open a scrapbook and press PIN — it shows up here as a binder.</Empty>
      )}
      <h1 className="outline-title slide__title">PINNED</h1>
    </>
  );
}

/* ── 03 TODAY: one random reference a day, labelled with straight leader lines ── */
function TodaySlide({ items, tabs }: { items: Item[]; tabs: Tab[] }) {
  const day = todayKey();
  const pick = useMemo(() => {
    if (!items.length) return undefined;
    const pool = [...items].sort((a, b) => (a.id < b.id ? -1 : 1));
    return pool[hash(day) % pool.length];
  }, [items, day]);

  const tab = pick && tabs.find((t) => t.id === pick.tabId);
  const sub = pick && tab?.subs.find((s) => s.id === pick.subId);
  let host = '';
  try {
    host = pick?.sourceUrl ? new URL(pick.sourceUrl).hostname.replace(/^www\./, '') : '';
  } catch {
    host = pick?.sourceUrl ?? '';
  }

  // labels in reading order
  const labels: { key: string; value: ReactNode }[] = [
    { key: 'TITLE', value: pick?.title || 'Untitled' },
    { key: 'FILED IN', value: `${tab?.name ?? '—'}${sub ? ` / ${sub.name}` : ''}` },
    { key: 'TAGS', value: pick?.tags.length ? pick.tags.map((t) => `#${t}`).join(' ') : '—' },
    {
      key: 'SOURCE',
      value: pick?.sourceUrl ? (
        <a href={pick.sourceUrl} target="_blank" rel="noreferrer">
          {host} ↗
        </a>
      ) : (
        '—'
      ),
    },
    { key: 'ADDED', value: pick ? fmtDate(pick.createdAt) : '' },
    {
      key: 'COLORS',
      value: (
        <span className="today__swatches">
          {pick?.colors.slice(0, 5).map((c) => (
            <Link key={c} to={`/search?color=${c.slice(1)}`} className="today__swatch" style={{ background: c }} aria-label={`Search color ${c}`} />
          ))}
        </span>
      ),
    },
  ];


  // the picture sits in the middle column; labels zigzag left ↔ right (01 left, 02 right, …)
  const ratio = pick ? pick.width / pick.height || 1 : 1;
  // as wide as fits, but never taller than the space above the big TODAY heading
  const imgWidth = `min(400px, 28vw, calc((100vh - 420px) * ${ratio}))`;
  const column = (side: 0 | 1) =>
    labels
      .map((l, i) => ({ ...l, n: i + 1 }))
      .filter((l) => (l.n - 1) % 2 === side)
      .map((l) => (
        <div key={l.key} className={`today__label today__label--${l.n}`}>
          <span className="mono today__key">
            ({pad(l.n)}) {l.key}
          </span>
          <span className="today__val">{l.value}</span>
        </div>
      ));

  const grid = (ghost: boolean) => (
    <div className={`today__grid ${ghost ? 'today__ghost' : ''}`} aria-hidden={ghost || undefined} inert={ghost || undefined}>
      <div className="today__col today__col--left">{column(0)}</div>
      {ghost ? (
        <div style={{ width: imgWidth }} />
      ) : (
        <Link to={itemPath(pick!)} className="today__img" aria-label={`Open ${pick!.title || "today's pick"}`} style={{ width: imgWidth }}>
          <Thumb imageId={pick!.thumbId} alt="" ratio={ratio} lazy={false} fit="contain" />
        </Link>
      )}
      <div className="today__col today__col--right">{column(1)}</div>
    </div>
  );

  return (
    <>
      <p className="mono slide__meta">03 — TODAY'S PICK · {day.replace(/-/g, '.')} · NEW ONE TOMORROW</p>
      {pick ? (
        <div className="today">
          {/* the same labels, mirrored and faint: print showing through from the back of the sheet */}
          {grid(true)}
          {grid(false)}
        </div>
      ) : (
        <Empty link={{ to: '/upload', text: '(+) Upload the first one →' }}>Upload a few references and one is picked at random every day.</Empty>
      )}
      <h1 className="outline-title slide__title">TODAY</h1>
    </>
  );
}

/* ── 04 RECENT: newest additions from every tab ────────────────────── */
function RecentSlide({ items, tabs }: { items: Item[]; tabs: Tab[] }) {
  const recent = [...items].sort((a, b) => b.createdAt - a.createdAt).slice(0, RECENT_COUNT);
  return (
    <>
      <p className="mono slide__meta">04 — RECENTLY ADDED · ALL TABS · {recent.length} OF {items.length}</p>
      {recent.length ? (
        <ol className="recent">
          {recent.map((i, n) => (
            <li key={i.id}>
              <Link to={itemPath(i)} className="recent__item">
                <Thumb imageId={i.thumbId} alt={i.title} className="recent__img" />
                <span className="recent__meta mono">
                  <span>{pad(n + 1)}</span>
                  <span className="recent__tab">{(tabs.find((t) => t.id === i.tabId)?.name ?? '').toUpperCase()}</span>
                </span>
                <span className="recent__date mono">{fmtDate(i.createdAt)}</span>
                {i.title && <span className="recent__title">{i.title}</span>}
              </Link>
            </li>
          ))}
        </ol>
      ) : (
        <Empty link={{ to: '/upload', text: '(+) Upload →' }}>Your latest additions from every tab land here.</Empty>
      )}
      <h1 className="outline-title slide__title">RECENT</h1>
    </>
  );
}

export default function MainPage() {
  const { tabs, items, scrapbooks } = useData();
  const [index, setIndex] = useState(0);
  const lockedUntil = useRef(0);
  const touchY = useRef<number | null>(null);

  const go = useCallback((next: number) => {
    setIndex(Math.max(0, Math.min(SLIDES.length - 1, next)));
  }, []);

  const step = useCallback((dir: 1 | -1) => {
    const now = Date.now();
    if (now < lockedUntil.current) return;
    lockedUntil.current = now + LOCK_MS;
    setIndex((cur) => Math.max(0, Math.min(SLIDES.length - 1, cur + dir)));
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable]')) return;
      if (['ArrowDown', 'ArrowRight', 'PageDown'].includes(e.key)) {
        e.preventDefault();
        step(1);
      }
      if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)) {
        e.preventDefault();
        step(-1);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step]);

  function render(key: (typeof SLIDES)[number]['key']) {
    switch (key) {
      case 'index':
        return <IndexSlide books={scrapbooks} tabs={tabs} itemCount={items.length} />;
      case 'pinned':
        return <PinnedSlide books={scrapbooks} tabs={tabs} />;
      case 'today':
        return <TodaySlide items={items} tabs={tabs} />;
      case 'recent':
        return <RecentSlide items={items} tabs={tabs} />;
    }
  }

  return (
    <div
      className="main"
      onWheel={(e) => {
        if (Math.abs(e.deltaY) > 15) step(e.deltaY > 0 ? 1 : -1);
      }}
      onTouchStart={(e) => {
        touchY.current = e.touches[0].clientY;
      }}
      onTouchEnd={(e) => {
        if (touchY.current === null) return;
        const dy = touchY.current - e.changedTouches[0].clientY;
        if (Math.abs(dy) > 50) step(dy > 0 ? 1 : -1);
        touchY.current = null;
      }}
    >
      <div className="main__track" style={{ transform: `translateY(${-index * 100}%)` }}>
        {SLIDES.map((s, i) => (
          <section key={s.key} className={`slide slide--${s.key}`} aria-label={s.label} aria-hidden={i !== index} inert={i !== index}>
            {render(s.key)}
          </section>
        ))}
      </div>

      {/* copier scan line sweeping across on every slide change */}
      <div key={index} className="main__scan" aria-hidden="true" />

      <nav className="main__nav mono" aria-label="Slides">
        {SLIDES.map((s, i) => (
          <button
            key={s.key}
            type="button"
            className={i === index ? 'is-current' : undefined}
            aria-current={i === index ? 'step' : undefined}
            onClick={() => go(i)}
          >
            {i === index ? '● ' : ''}
            {pad(i + 1)} {s.label}
          </button>
        ))}
      </nav>

      <div className="main__counter">
        {index === 0 && <div className="mono main__hint">SCROLL ↓</div>}
        <span>{pad(index + 1)}</span>
        <span className="main__counter-total"> / {pad(SLIDES.length)}</span>
      </div>
    </div>
  );
}
