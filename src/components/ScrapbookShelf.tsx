import type { MouseEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Scrapbook, Tab } from '../lib/types';
import { bookPath } from '../lib/paths';
import { useData } from '../state/data';
import { DELETE, useDialog } from './Dialog';
import Thumb from './Thumb';
import './ScrapbookShelf.css';

export function firstItemId(b: Scrapbook) {
  return b.pages.find((p) => p.elements.length)?.elements[0]?.itemId;
}

/** One binder: ring holes on the spine, label-maker strip, cover image. */
export function Binder({ book, tabName, to, onContextMenu }: { book: Scrapbook; tabName: string; to: string; onContextMenu?: (e: MouseEvent) => void }) {
  const { itemsById } = useData();
  const cover = itemsById.get(firstItemId(book) ?? '');
  return (
    <Link to={to} className="binder" onContextMenu={onContextMenu} aria-label={`Open scrapbook ${book.title}`}>
      <span className="binder__spine" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <span className="binder__body">
        <span className="binder__top">
          <span className="binder__strip mono">{tabName.toUpperCase()}</span>
          {book.pinned && (
            <svg className="binder__pin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-label="Pinned" role="img">
              <path d="M9 3h6l-1 6 4 4H6l4-4z" />
              <path d="M12 13v8" />
            </svg>
          )}
        </span>
        {cover ? <Thumb imageId={cover.thumbId} alt="" className="binder__cover" /> : <span className="binder__cover binder__cover--empty mono">EMPTY</span>}
        <span className="binder__title">{book.title}</span>
        <span className="binder__meta mono">
          {book.chapters.length} CH · {book.pages.length} P.
        </span>
      </span>
    </Link>
  );
}

export default function ScrapbookShelf({ tab }: { tab: Tab }) {
  const { scrapbooks, createScrapbook, updateScrapbook, deleteScrapbook } = useData();
  const dialog = useDialog();
  const navigate = useNavigate();
  const books = scrapbooks.filter((b) => b.tabId === tab.id);

  async function create() {
    const title = await dialog.ask({ title: 'New scrapbook', label: `IN ${tab.name.toUpperCase()}`, placeholder: 'Space Age Lamps', confirmText: 'CREATE' });
    if (!title) return;
    const id = await createScrapbook(tab.id, title);
    navigate(bookPath({ id, tabId: tab.id }));
  }

  async function edit(e: MouseEvent, b: Scrapbook) {
    e.preventDefault();
    const title = await dialog.ask({ title: 'Edit scrapbook', label: 'TITLE', initial: b.title, deleteLabel: 'DELETE SCRAPBOOK' });
    if (title === null) return;
    if (title === DELETE) {
      const ok = await dialog.confirm({ title: `Delete “${b.title}”?`, message: 'The scrapbook and its pages are removed. Its images stay in the library.', confirmText: 'DELETE', danger: true });
      if (ok) deleteScrapbook(b.id);
      return;
    }
    updateScrapbook(b.id, { title });
  }

  return (
    <>
      <p className="section-rule mono">
        SCRAPBOOKS — {books.length}
        <span className="section-rule__end hide-sm">RIGHT-CLICK TO RENAME</span>
      </p>
      <div className="shelf">
        {books.map((b) => (
          <Binder key={b.id} book={b} tabName={tab.name} to={bookPath(b)} onContextMenu={(e) => edit(e, b)} />
        ))}
        <button type="button" className="shelf__new mono" onClick={create}>
          + NEW SCRAPBOOK
        </button>
      </div>
    </>
  );
}
