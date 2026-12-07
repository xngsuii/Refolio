import { useState } from 'react';
import { itemIdsIn } from '../lib/layout';
import type { Item } from '../lib/types';
import { useData } from '../state/data';
import { useDialog } from './Dialog';

/** Small inline panel in the detail view: pick a scrapbook (+ chapter) and drop the image onto its next free page. */
export default function AddToScrapbook({ item, onDone }: { item: Item; onDone: (msg: string) => void }) {
  const { scrapbooks, tabs, createScrapbook, addToScrapbook, addChapter } = useData();
  const dialog = useDialog();
  const sameTab = scrapbooks.filter((b) => b.tabId === item.tabId);
  const [bookId, setBookId] = useState(sameTab[0]?.id ?? scrapbooks[0]?.id ?? '');
  const [chapterId, setChapterId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const book = scrapbooks.find((b) => b.id === bookId);
  const already = book ? itemIdsIn(book).has(item.id) : false;

  async function newBook() {
    const tab = tabs.find((t) => t.id === item.tabId);
    const title = await dialog.ask({ title: 'New scrapbook', label: `IN ${(tab?.name ?? 'this tab').toUpperCase()}`, confirmText: 'CREATE' });
    if (!title) return;
    setBusy(true);
    try {
      const id = await createScrapbook(item.tabId, title);
      setBookId(id);
      setChapterId('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function newChapter() {
    if (!book) return;
    const title = await dialog.ask({ title: 'New chapter', label: `IN “${book.title.toUpperCase()}”`, placeholder: 'Bauhaus', confirmText: 'CREATE' });
    if (!title) return;
    setBusy(true);
    try {
      setChapterId(await addChapter(book.id, title));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function add() {
    if (!book) return setError('Pick a scrapbook first.');
    setBusy(true);
    setError('');
    try {
      await addToScrapbook(book.id, item, chapterId || null);
      onDone(`Added to “${book.title}”.`);
    } catch (e) {
      setError((e as Error).message || 'Could not add.');
      setBusy(false);
    }
  }

  return (
    <div className="addsb mono">
      <p className="detail__label">ADD TO SCRAPBOOK</p>
      {scrapbooks.length === 0 ? (
        <p className="addsb__note">No scrapbooks yet.</p>
      ) : (
        <div className="addsb__row">
          <label>
            SCRAPBOOK
            <select
              value={bookId}
              onChange={(e) => {
                setBookId(e.target.value);
                setChapterId('');
              }}
            >
              {tabs.map((t) => {
                const books = scrapbooks.filter((b) => b.tabId === t.id);
                if (!books.length) return null;
                return (
                  <optgroup key={t.id} label={t.name.toUpperCase()}>
                    {books.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title}
                      </option>
                    ))}
                  </optgroup>
                );
              })}
            </select>
          </label>
          <label>
            CHAPTER
            <select value={chapterId} onChange={(e) => setChapterId(e.target.value)} disabled={!book}>
              <option value="">— NONE —</option>
              {book?.chapters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {already && <p className="addsb__note">Already in this scrapbook — adding places it again on a new spot.</p>}
      {error && (
        <p className="detail__error" role="alert">
          {error}
        </p>
      )}
      <div className="addsb__actions">
        <button type="button" className="btn btn--accent" onClick={add} disabled={busy || !book}>
          {busy ? 'WORKING…' : 'ADD →'}
        </button>
        <button type="button" className="addsb__link" onClick={newBook} disabled={busy}>
          + NEW SCRAPBOOK
        </button>
        {book && (
          <button type="button" className="addsb__link" onClick={newChapter} disabled={busy}>
            + NEW CHAPTER
          </button>
        )}
        <button type="button" className="addsb__link" onClick={() => onDone('')}>
          CANCEL
        </button>
      </div>
    </div>
  );
}
