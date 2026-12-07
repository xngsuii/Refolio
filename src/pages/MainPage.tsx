import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import './MainPage.css';

type Slide = { key: string; label: string; render: () => ReactNode };

const SLIDES: Slide[] = [
  {
    key: 'index',
    label: 'INDEX',
    render: () => (
      <>
        <p className="mono slide__meta">VOL.01 — INDEX OF SCRAPBOOKS<br />0 SCRAPBOOKS · 0 ITEMS</p>
        <div className="slide__empty">
          <p className="mono">No scrapbooks yet. Their covers will be linked here like a table of contents.</p>
          <Link to="/t/product" className="label-link slide__empty-link">(01) Start a scrapbook in a tab →</Link>
        </div>
        <h1 className="outline-title slide__title">INDEX</h1>
      </>
    ),
  },
  {
    key: 'pinned',
    label: 'PINNED',
    render: () => (
      <>
        <p className="mono slide__meta">02 — PINNED SCRAPBOOKS · DRAG TO REORDER</p>
        <div className="slide__empty">
          <p className="mono">Pin a scrapbook and it shows up here as a binder.</p>
        </div>
        <h1 className="outline-title slide__title">PINNED</h1>
      </>
    ),
  },
  {
    key: 'today',
    label: 'TODAY',
    render: () => (
      <>
        <p className="mono slide__meta">03 — TODAY'S PICK · RANDOM, FIXED FOR 24H</p>
        <div className="slide__empty">
          <p className="mono">Upload a few references and one is picked at random every day.</p>
          <Link to="/upload" className="label-link slide__empty-link">(+) Upload the first one →</Link>
        </div>
        <h1 className="outline-title slide__title">TODAY</h1>
      </>
    ),
  },
  {
    key: 'recent',
    label: 'RECENT',
    render: () => (
      <>
        <p className="mono slide__meta">04 — RECENTLY ADDED · ALL TABS</p>
        <div className="slide__empty">
          <p className="mono">Your latest additions from every tab land here.</p>
        </div>
        <h1 className="outline-title slide__title">RECENT</h1>
      </>
    ),
  },
];

const pad = (n: number) => String(n).padStart(2, '0');
const LOCK_MS = 900; // one wheel gesture = one slide

export default function MainPage() {
  const [index, setIndex] = useState(0);
  const lockedUntil = useRef(0);
  const touchY = useRef<number | null>(null);

  const go = useCallback((next: number) => {
    setIndex((cur) => {
      const clamped = Math.max(0, Math.min(SLIDES.length - 1, next));
      return clamped === cur ? cur : clamped;
    });
  }, []);

  const step = useCallback(
    (dir: 1 | -1) => {
      const now = Date.now();
      if (now < lockedUntil.current) return;
      lockedUntil.current = now + LOCK_MS;
      setIndex((cur) => Math.max(0, Math.min(SLIDES.length - 1, cur + dir)));
    },
    [],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable]')) return;
      if (['ArrowDown', 'ArrowRight', 'PageDown'].includes(e.key)) { e.preventDefault(); step(1); }
      if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); step(-1); }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step]);

  return (
    <div
      className="main"
      onWheel={(e) => { if (Math.abs(e.deltaY) > 15) step(e.deltaY > 0 ? 1 : -1); }}
      onTouchStart={(e) => { touchY.current = e.touches[0].clientY; }}
      onTouchEnd={(e) => {
        if (touchY.current === null) return;
        const dy = touchY.current - e.changedTouches[0].clientY;
        if (Math.abs(dy) > 50) step(dy > 0 ? 1 : -1);
        touchY.current = null;
      }}
    >
      <div className="main__track" style={{ transform: `translateY(${-index * 100}%)` }}>
        {SLIDES.map((s, i) => (
          <section key={s.key} className="slide" aria-label={s.label} aria-hidden={i !== index} inert={i !== index}>
            {s.render()}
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
            {i === index ? '● ' : ''}{pad(i + 1)} {s.label}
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
