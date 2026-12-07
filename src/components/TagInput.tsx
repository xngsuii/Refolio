import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import { topTags } from '../lib/search';
import { useData } from '../state/data';
import './TagInput.css';

type Props = {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
};

/** edit distance where swapping two neighbours counts as one typo (#grian → #grain) */
function distance(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
}

const MAX = 8;

/**
 * "#chrome #1970s" text box that suggests existing tags while you type the current word:
 * tags starting with it first, then ones containing it, then near-misses (typos).
 * ↑ ↓ to move, Enter / Tab to pick, Esc to close.
 */
export default function TagInput({ value, onChange, placeholder }: Props) {
  const { items } = useData();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);

  const all = useMemo(() => topTags(items, 9999), [items]);

  // the word being typed = everything after the last space or comma
  const cut = Math.max(value.lastIndexOf(' '), value.lastIndexOf(','));
  const word = value.slice(cut + 1).replace(/^#+/, '').toLowerCase();
  const typed = new Set(
    value
      .slice(0, cut + 1)
      .split(/[\s,]+/)
      .map((t) => t.replace(/^#+/, '').toLowerCase())
      .filter(Boolean),
  );

  const suggestions = useMemo(() => {
    const pool = all.filter(([t]) => !typed.has(t) && t !== word);
    if (!word) return pool.slice(0, MAX).map(([t, n]) => ({ t, n, near: false }));
    const scored = pool
      .map(([t, n]) => {
        const score = t.startsWith(word) ? 0 : t.includes(word) ? 1 : word.length >= 3 && distance(word, t.slice(0, word.length + 1)) <= (word.length > 5 ? 2 : 1) ? 2 : -1;
        return { t, n, score };
      })
      .filter((s) => s.score >= 0)
      .sort((a, b) => a.score - b.score || b.n - a.n);
    return scored.slice(0, MAX).map((s) => ({ t: s.t, n: s.n, near: s.score === 2 }));
  }, [all, word, value]); // eslint-disable-line react-hooks/exhaustive-deps

  const show = open && suggestions.length > 0;

  function pick(tag: string) {
    onChange(`${value.slice(0, cut + 1)}#${tag} `);
    setHi(0);
  }

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (!show) {
      if (e.key === 'ArrowDown') setOpen(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHi((h) => (h + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHi((h) => (h - 1 + suggestions.length) % suggestions.length);
    } else if ((e.key === 'Enter' || e.key === 'Tab') && word) {
      e.preventDefault();
      pick(suggestions[Math.min(hi, suggestions.length - 1)].t);
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      setOpen(false);
    }
  }

  return (
    <span className="taginput">
      <input
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setHi(0);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKey}
        placeholder={placeholder}
        role="combobox"
        aria-expanded={show}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
      />
      {show && (
        <ul className="taginput__list mono" id={listId} role="listbox">
          {!word && <li className="taginput__head">MOST USED</li>}
          {suggestions.map((s, i) => (
            <li
              key={s.t}
              role="option"
              aria-selected={i === hi}
              className={`taginput__opt ${i === hi ? 'is-hi' : ''}`}
              onMouseDown={(e) => {
                e.preventDefault(); // keep focus in the box
                pick(s.t);
              }}
              onMouseEnter={() => setHi(i)}
            >
              <span>#{s.t}</span>
              <span className="taginput__n">
                {s.near ? 'SIMILAR · ' : ''}
                {s.n}
              </span>
            </li>
          ))}
        </ul>
      )}
    </span>
  );
}
