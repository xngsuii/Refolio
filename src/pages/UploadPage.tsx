import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { prepareImage, type Prepared } from '../lib/images';
import { parseTags } from '../lib/tags';
import { fetchSiteInfo } from '../lib/microlink';
import TagInput from '../components/TagInput';
import { useData } from '../state/data';
import { imageFilesFrom, onQueued, takeQueuedFiles } from '../state/uploadQueue';
import './UploadPage.css';

type Entry = {
  key: string;
  file: File;
  preview: string;
  status: 'preparing' | 'ready' | 'saving' | 'saved' | 'error';
  prepared?: Prepared;
  error?: string;
};

const LAST_TAB = 'da-last-upload-tab';
const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);

export default function UploadPage() {
  const { tabs, addItem } = useData();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const fileInput = useRef<HTMLInputElement>(null);

  const [entries, setEntries] = useState<Entry[]>([]);
  const [dragging, setDragging] = useState(false);
  const [tabId, setTabId] = useState(() => params.get('tab') || localStorage.getItem(LAST_TAB) || '');
  const [subId, setSubId] = useState('');
  const [tags, setTags] = useState('');
  const [sourceUrl, setSourceUrl] = useState(() => params.get('url') ?? '');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const tab = tabs.find((t) => t.id === tabId) ?? tabs[0];
  useEffect(() => {
    if (tab && tab.id !== tabId) setTabId(tab.id);
  }, [tab, tabId]);
  useEffect(() => setSubId(''), [tabId]);

  function patch(key: string, p: Partial<Entry>) {
    setEntries((es) => es.map((e) => (e.key === key ? { ...e, ...p } : e)));
  }

  function addFiles(files: File[]) {
    if (!files.length) return;
    setFormError('');
    const fresh: Entry[] = files.map((file) => ({
      key: `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`,
      file,
      preview: URL.createObjectURL(file),
      status: 'preparing',
    }));
    setEntries((es) => [...es, ...fresh]);
    fresh.forEach((e) =>
      prepareImage(e.file)
        .then((prepared) => patch(e.key, { status: 'ready', prepared }))
        .catch((err: Error) => patch(e.key, { status: 'error', error: err.message })),
    );
  }

  // files pasted/dropped elsewhere on the site before we opened
  useEffect(() => {
    addFiles(takeQueuedFiles());
    return onQueued(() => addFiles(takeQueuedFiles()));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Ctrl+V while on this screen
  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      const t = e.target;
      if (t instanceof Element && t.closest('input, textarea')) return;
      const files = imageFilesFrom(e.clipboardData);
      if (files.length) {
        e.preventDefault();
        addFiles(files);
      }
    }
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // free object URLs when leaving
  const previews = useRef<string[]>([]);
  previews.current = entries.map((e) => e.preview);
  useEffect(() => () => previews.current.forEach((u) => URL.revokeObjectURL(u)), []);

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    addFiles(imageFilesFrom(e.dataTransfer));
  }

  function remove(key: string) {
    setEntries((es) => {
      const gone = es.find((e) => e.key === key);
      if (gone) URL.revokeObjectURL(gone.preview);
      return es.filter((e) => e.key !== key);
    });
  }

  const pending = entries.filter((e) => e.status === 'ready' || e.status === 'error' || e.status === 'saving');
  const readyCount = entries.filter((e) => e.status === 'ready').length;
  const preparing = entries.some((e) => e.status === 'preparing');
  const savedAll = entries.length > 0 && entries.every((e) => e.status === 'saved');

  const isSites = tab?.view === 'cards';
  const [fetching, setFetching] = useState(false);
  const [fetchMsg, setFetchMsg] = useState('');

  /** Sites: read title, description and a screenshot from the URL */
  async function autofill() {
    if (!sourceUrl.trim() || fetching) return;
    setFetching(true);
    setFetchMsg('');
    try {
      const info = await fetchSiteInfo(sourceUrl);
      setSourceUrl(info.url);
      setTitle((t) => t || info.title);
      setNote((n) => n || info.description);
      if (info.screenshot) addFiles([info.screenshot]);
      setFetchMsg(
        info.screenshot
          ? 'Filled in. Not happy with the screenshot? Remove it and paste your own with Ctrl+V.'
          : '!Got the title, but no screenshot came back. Paste your own capture with Ctrl+V.',
      );
    } catch (err) {
      setFetchMsg(`!${(err as Error).message}`);
    } finally {
      setFetching(false);
    }
  }

  // arrived with ?url= (a link pasted on the Sites tab) → fetch right away, once
  const autoFetched = useRef(false);
  useEffect(() => {
    if (autoFetched.current || !isSites || !params.get('url')) return;
    autoFetched.current = true;
    autofill();
  }, [isSites]); // eslint-disable-line react-hooks/exhaustive-deps

  const backTo = useMemo(() => (tab ? `/t/${tab.id}` : '/'), [tab]);

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    setFormError('');
    if (!entries.length) return setFormError('Add at least one image first.');
    if (preparing) return setFormError('Wait until every image is processed.');
    if (!readyCount) return setFormError('No images are ready to save.');
    if (!tab) return setFormError('Pick a tab.');
    const url = sourceUrl.trim();
    if (url && !/^https?:\/\//i.test(url)) return setFormError('Source URL should start with http:// or https://');

    setSaving(true);
    localStorage.setItem(LAST_TAB, tab.id);
    for (const e of entries) {
      if (e.status !== 'ready' || !e.prepared) continue;
      patch(e.key, { status: 'saving' });
      try {
        await addItem(e.prepared, {
          tabId: tab.id,
          subId: subId || null,
          title: title.trim(),
          note: note.trim(),
          sourceUrl: url,
          tags: parseTags(tags),
        });
        patch(e.key, { status: 'saved' });
      } catch (err) {
        patch(e.key, { status: 'error', error: (err as Error).message || 'Save failed' });
      }
    }
    setSaving(false);
  }

  useEffect(() => {
    if (savedAll && !saving) navigate(backTo);
  }, [savedAll, saving, navigate, backTo]);

  return (
    <div className="upload">
      <section className="upload__panel" aria-labelledby="upload-title">
        <div className="upload__top">
          <h1 id="upload-title" className="upload__title">
            Upload <span className="mono">— {entries.length} FILE{entries.length === 1 ? '' : 'S'}</span>
          </h1>
          <Link to={backTo} className="upload__close" aria-label="Close">
            ×
          </Link>
        </div>

        <div className="upload__cols">
          <div className="upload__left">
            <button
              type="button"
              className={`upload__drop ${dragging ? 'is-over' : ''}`}
              onClick={() => fileInput.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
            >
              <span className="upload__drop-big">
                DROP · PASTE
                <br />
                BROWSE
              </span>
              <span className="mono">CTRL+V ANYWHERE ON THE SITE OPENS THIS PANEL</span>
            </button>
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                addFiles(Array.from(e.target.files ?? []));
                e.target.value = '';
              }}
            />

            {entries.length > 0 && <p className="mono upload__qlabel">QUEUE — AUTO: WEBP · 1600 / 500PX · COLORS</p>}
            <ul className="upload__queue">
              {entries.map((e) => (
                <li key={e.key} className="upload__row">
                  <img src={e.preview} alt="" className="upload__mini" />
                  <div className="upload__info mono">
                    <span className="upload__name">{e.file.name || 'pasted image'}</span>
                    <span className={`upload__status ${e.status === 'error' ? 'is-error' : ''}`}>
                      {e.status === 'preparing' && 'PROCESSING…'}
                      {e.status === 'ready' &&
                        `${e.prepared!.type === 'gif' ? 'GIF KEPT' : 'WEBP'} · ${e.prepared!.width}×${e.prepared!.height} · ${kb(e.prepared!.bytes)}`}
                      {e.status === 'saving' && 'SAVING…'}
                      {e.status === 'saved' && 'SAVED ✓'}
                      {e.status === 'error' && e.error}
                    </span>
                    <span className="upload__bar">
                      <span style={{ width: e.status === 'preparing' ? '35%' : e.status === 'saving' ? '70%' : '100%' }} />
                    </span>
                  </div>
                  {e.prepared && (
                    <span className="upload__swatches" aria-label="Extracted colors">
                      {e.prepared.colors.slice(0, 5).map((c) => (
                        <span key={c} style={{ background: c }} title={c} />
                      ))}
                    </span>
                  )}
                  {e.status !== 'saving' && e.status !== 'saved' && (
                    <button type="button" className="upload__remove mono" onClick={() => remove(e.key)} aria-label={`Remove ${e.file.name}`}>
                      ×
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <form className="upload__form mono" onSubmit={onSubmit} noValidate>
            <label>
              TAB
              <select value={tab?.id ?? ''} onChange={(e) => setTabId(e.target.value)}>
                {tabs.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name.toUpperCase()}
                  </option>
                ))}
              </select>
            </label>
            <label>
              SUB
              <select value={subId} onChange={(e) => setSubId(e.target.value)}>
                <option value="">— NONE —</option>
                {tab?.subs.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name.toUpperCase()}
                  </option>
                ))}
              </select>
            </label>
            <label className="span2">
              TAGS
              <TagInput value={tags} onChange={setTags} placeholder="#chrome #1970s" />
            </label>
            <label className="span2">
              {isSites ? 'SITE URL' : 'SOURCE URL'}
              <span className="upload__urlrow">
                <input
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (isSites && e.key === 'Enter') {
                      e.preventDefault();
                      autofill();
                    }
                  }}
                  placeholder="https://"
                  inputMode="url"
                />
                {isSites && (
                  <button type="button" className="btn mono" onClick={autofill} disabled={fetching || !sourceUrl.trim()}>
                    {fetching ? 'FETCHING…' : 'FETCH ↓'}
                  </button>
                )}
              </span>
              {isSites && (
                <span className={`upload__fetchnote ${fetchMsg.startsWith('!') ? 'is-error' : ''}`} role="status">
                  {fetchMsg.replace(/^!/, '') || 'FETCH fills the title, memo and a screenshot automatically (Microlink, ~50 a day).'}
                </span>
              )}
            </label>
            <label className="span2">
              TITLE
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="optional" />
            </label>
            <label className="span2">
              MEMO
              <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="why this reference" rows={3} />
            </label>
            {entries.length > 1 && (
              <p className="span2 upload__hint">These settings apply to all {entries.length} files. Fine-tune each one later in its detail view.</p>
            )}
            {formError && (
              <p className="span2 upload__error" role="alert">
                {formError}
              </p>
            )}
            <div className="span2 upload__actions">
              <Link to={backTo} className="btn mono">
                CANCEL
              </Link>
              <button type="submit" className="btn btn--accent mono" disabled={saving}>
                {saving ? 'SAVING…' : `SAVE ${readyCount || pending.length || ''} ITEM${readyCount === 1 ? '' : 'S'} →`}
              </button>
            </div>
          </form>
        </div>
      </section>
    </div>
  );
}
