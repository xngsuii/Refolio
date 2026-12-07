import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

type Props<T> = {
  items: T[];
  /** height / width of each item, used to balance the columns */
  ratio: (item: T) => number;
  render: (item: T) => ReactNode;
  getKey: (item: T) => string;
  minColumnWidth?: number;
  gap?: number;
};

/** Pinterest-style columns: each item goes into the currently shortest column (keeps newest-first reading order). */
export default function Masonry<T>({ items, ratio, render, getKey, minColumnWidth = 220, gap = 16 }: Props<T>) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const count = Math.max(2, Math.floor((width + gap) / (minColumnWidth + gap)) || 2);

  const columns = useMemo(() => {
    const cols: T[][] = Array.from({ length: count }, () => []);
    const heights = new Array(count).fill(0);
    for (const it of items) {
      let k = 0;
      for (let c = 1; c < count; c++) if (heights[c] < heights[k] - 0.01) k = c;
      cols[k].push(it);
      heights[k] += ratio(it) + 0.08; // + gap, in "column widths"
    }
    return cols;
  }, [items, count, ratio]);

  return (
    <div ref={box} style={{ display: 'flex', gap, alignItems: 'flex-start' }}>
      {columns.map((col, i) => (
        <div key={i} style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap }}>
          {col.map((it) => (
            <div key={getKey(it)}>{render(it)}</div>
          ))}
        </div>
      ))}
    </div>
  );
}
