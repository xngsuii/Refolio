import { useRef, type PointerEvent as RPointerEvent } from 'react';
import { Link } from 'react-router-dom';
import type { Page, PageElement } from '../lib/types';
import { useData } from '../state/data';
import Thumb from './Thumb';
import './PageView.css';

type Mode = 'move' | 'resize' | 'rotate' | 'p1' | 'p2';

type Props = {
  page?: Page;
  side: 'left' | 'right';
  /** view mode: where clicking an image goes */
  hrefFor: (itemId: string) => string;
  editing?: boolean;
  active?: boolean;
  selectedId?: string | null;
  textEditId?: string | null;
  onSelect?: (id: string | null) => void;
  onActivate?: () => void;
  onChange?: (id: string, patch: Partial<PageElement>) => void;
  onTextEdit?: (id: string | null) => void;
  /** edit mode: a move-drag finished (the spread may hand the element to the other page) */
  onDragEnd?: (id: string) => void;
  /** view mode: shown on a blank page as "add images here" */
  onAddHere?: () => void;
};

const KEEP_RATIO = new Set(['item', 'postit']);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** What an element looks like (same in view and edit mode). */
function Body({ el }: { el: PageElement }) {
  const { itemsById } = useData();
  switch (el.kind) {
    case 'item': {
      const item = itemsById.get(el.itemId ?? '');
      if (!item) return <span className="pv-missing mono">MISSING</span>;
      // small elements use the thumbnail, big ones the full image
      return <Thumb imageId={el.w > 40 ? item.imageId : item.thumbId} alt={item.title} style={{ width: '100%', height: '100%' }} />;
    }
    case 'text':
      return (
        <span className="pv-text" style={{ fontSize: `${el.size ?? 5}cqw`, color: el.color }}>
          {el.text}
        </span>
      );
    case 'postit':
      return (
        <span className="pv-postit mono" style={{ background: `${el.color ?? '#F5ECB0'}CC` }}>
          {el.text}
        </span>
      );
    case 'tape':
      return <span className="pv-tape" style={{ background: `${el.color ?? '#CFE3F7'}CC` }} />;
    case 'label':
      return <span className="pv-label mono">{el.text}</span>;
    case 'index':
      return (
        <span className="pv-index mono" style={{ background: el.color }}>
          {el.text}
        </span>
      );
    default:
      return null;
  }
}

export default function PageView(p: Props) {
  const { page, side, editing, selectedId } = p;
  const box = useRef<HTMLDivElement>(null);
  const elements = [...(page?.elements ?? [])].sort((a, b) => a.z - b.z);
  const lines = elements.filter((e) => e.kind === 'line');
  const blocks = elements.filter((e) => e.kind !== 'line');

  function startDrag(e: RPointerEvent, el: PageElement, mode: Mode) {
    if (!editing || !box.current) return;
    e.preventDefault();
    e.stopPropagation();
    p.onSelect?.(el.id);
    p.onActivate?.();
    const rect = box.current.getBoundingClientRect();
    const sx = e.clientX;
    const sy = e.clientY;
    const s = { ...el };

    function onMove(ev: PointerEvent) {
      const dx = ((ev.clientX - sx) / rect.width) * 100;
      const dy = ((ev.clientY - sy) / rect.height) * 100;
      let patch: Partial<PageElement> = {};
      if (mode === 'move') {
        patch = { x: s.x + dx, y: s.y + dy };
        if (s.kind === 'line') patch = { ...patch, x2: (s.x2 ?? 0) + dx, y2: (s.y2 ?? 0) + dy };
      } else if (mode === 'resize') {
        const w = clamp(s.w + dx, 3, 140);
        const h = KEEP_RATIO.has(s.kind) ? s.h * (w / s.w) : clamp(s.h + dy, 2, 140);
        patch = { w, h };
      } else if (mode === 'rotate') {
        const cx = rect.left + ((s.x + s.w / 2) / 100) * rect.width;
        const cy = rect.top + ((s.y + s.h / 2) / 100) * rect.height;
        let deg = (Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180) / Math.PI + 90;
        if (deg > 180) deg -= 360;
        if (Math.abs(deg) < 2.5) deg = 0; // snap straight
        patch = { rotation: Math.round(deg * 10) / 10 };
      } else if (mode === 'p1') {
        patch = { x: s.x + dx, y: s.y + dy };
      } else {
        patch = { x2: (s.x2 ?? 0) + dx, y2: (s.y2 ?? 0) + dy };
      }
      p.onChange?.(el.id, patch);
    }
    function onUp() {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (mode === 'move') p.onDragEnd?.(el.id);
    }
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  const editableText = (el: PageElement) => el.kind === 'text' || el.kind === 'postit' || el.kind === 'label' || el.kind === 'index';

  return (
    <div
      ref={box}
      className={`sb-page sb-page--${side} paper--${page?.paper ?? (side === 'left' ? 'grid' : 'lined')} ${editing ? 'is-editing' : ''} ${p.active ? 'is-active' : ''}`}
      onPointerDown={() => {
        if (!editing) return;
        p.onSelect?.(null);
        p.onActivate?.();
      }}
    >
      {!editing && p.onAddHere && !page?.elements.length && (
        <button type="button" className="sb-page__add mono" onClick={p.onAddHere}>
          <span>BLANK PAGE</span>
          <span className="sb-page__add-link">(+) Add images here →</span>
        </button>
      )}

      <span className="sb-page__holes" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>

      {/* lines live in one SVG laid over the page (0–100 in both directions) */}
      {lines.length > 0 && (
        <svg className="pv-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden={!editing}>
          {lines.map((l) => (
            <g key={l.id}>
              <line x1={l.x} y1={l.y} x2={l.x2} y2={l.y2} stroke={l.color ?? '#2B3BFF'} strokeWidth="1" vectorEffect="non-scaling-stroke" />
              {editing && (
                <line
                  className="pv-line-hit"
                  x1={l.x}
                  y1={l.y}
                  x2={l.x2}
                  y2={l.y2}
                  stroke="transparent"
                  strokeWidth="14"
                  vectorEffect="non-scaling-stroke"
                  onPointerDown={(e) => startDrag(e, l, 'move')}
                />
              )}
            </g>
          ))}
        </svg>
      )}
      {lines.map((l) => (
        <span key={`${l.id}-dot`} className="pv-dot" style={{ left: `${l.x2}%`, top: `${l.y2}%`, background: l.color ?? '#2B3BFF' }} aria-hidden="true" />
      ))}

      {blocks.map((el) => {
        const style = {
          left: `${el.x}%`,
          top: `${el.y}%`,
          width: `${el.w}%`,
          height: `${el.h}%`,
          transform: `rotate(${el.rotation}deg)`,
          zIndex: el.z,
        };
        const cls = `sb-el sb-el--${el.kind} ${selectedId === el.id ? 'is-selected' : ''}`;

        if (!editing) {
          return el.kind === 'item' && el.itemId ? (
            <Link key={el.id} to={p.hrefFor(el.itemId)} className={cls} style={style} aria-label="Open image">
              <Body el={el} />
            </Link>
          ) : (
            <div key={el.id} className={cls} style={style}>
              <Body el={el} />
            </div>
          );
        }

        const typing = p.textEditId === el.id;
        return (
          <div
            key={el.id}
            className={cls}
            style={style}
            onPointerDown={(e) => !typing && startDrag(e, el, 'move')}
            onDoubleClick={() => editableText(el) && p.onTextEdit?.(el.id)}
          >
            {typing ? (
              <textarea
                className={`pv-textarea ${el.kind === 'text' ? '' : 'mono'}`}
                style={el.kind === 'text' ? { fontSize: `${el.size ?? 5}cqw`, color: el.color } : undefined}
                autoFocus
                value={el.text ?? ''}
                onChange={(e) => p.onChange?.(el.id, { text: e.target.value })}
                onBlur={() => p.onTextEdit?.(null)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === 'Escape') p.onTextEdit?.(null);
                }}
                onPointerDown={(e) => e.stopPropagation()}
                aria-label="Edit text"
              />
            ) : (
              <Body el={el} />
            )}
            {selectedId === el.id && !typing && (
              <>
                <span className="pv-h pv-h--resize" onPointerDown={(e) => startDrag(e, el, 'resize')} aria-hidden="true" />
                <span className="pv-h pv-h--rotate" onPointerDown={(e) => startDrag(e, el, 'rotate')} aria-hidden="true" />
              </>
            )}
          </div>
        );
      })}

      {/* line end handles */}
      {editing &&
        lines
          .filter((l) => l.id === selectedId)
          .map((l) => (
            <span key={`${l.id}-h`}>
              <span className="pv-h pv-h--point" style={{ left: `${l.x}%`, top: `${l.y}%` }} onPointerDown={(e) => startDrag(e, l, 'p1')} aria-hidden="true" />
              <span className="pv-h pv-h--point" style={{ left: `${l.x2}%`, top: `${l.y2}%` }} onPointerDown={(e) => startDrag(e, l, 'p2')} aria-hidden="true" />
            </span>
          ))}
    </div>
  );
}
