import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import './Dialog.css';

/** Returned by `ask` when the user picks the extra delete action. */
export const DELETE = '__delete__';

type AskOptions = {
  title: string;
  label?: string;
  initial?: string;
  placeholder?: string;
  confirmText?: string;
  /** adds a secondary destructive button; `ask` then resolves to DELETE */
  deleteLabel?: string;
  note?: string;
};
type ConfirmOptions = { title: string; message?: string; confirmText?: string; danger?: boolean };
type NotifyOptions = { title: string; message?: string };

type Request =
  | ({ kind: 'ask' } & AskOptions & { resolve: (v: string | null) => void })
  | ({ kind: 'confirm' } & ConfirmOptions & { resolve: (v: boolean) => void })
  | ({ kind: 'notify' } & NotifyOptions & { resolve: () => void });

type Api = {
  ask: (o: AskOptions) => Promise<string | null>;
  confirm: (o: ConfirmOptions) => Promise<boolean>;
  notify: (o: NotifyOptions) => Promise<void>;
};

const DialogContext = createContext<Api | null>(null);

export function useDialog() {
  const d = useContext(DialogContext);
  if (!d) throw new Error('useDialog must be used inside <DialogProvider>');
  return d;
}

/** Site-styled replacements for window.prompt / confirm / alert. */
export function DialogProvider({ children }: { children: ReactNode }) {
  const [req, setReq] = useState<(Request & { n: number }) | null>(null);
  const counter = useRef(0);

  const ask = useCallback((o: AskOptions) => new Promise<string | null>((resolve) => setReq({ kind: 'ask', ...o, resolve, n: ++counter.current })), []);
  const confirm = useCallback((o: ConfirmOptions) => new Promise<boolean>((resolve) => setReq({ kind: 'confirm', ...o, resolve, n: ++counter.current })), []);
  const notify = useCallback((o: NotifyOptions) => new Promise<void>((resolve) => setReq({ kind: 'notify', ...o, resolve, n: ++counter.current })), []);
  const api = useMemo(() => ({ ask, confirm, notify }), [ask, confirm, notify]);
  const close = useCallback(() => setReq(null), []);

  return (
    <DialogContext.Provider value={api}>
      {children}
      {req && <DialogView key={req.n} req={req} close={close} />}
    </DialogContext.Provider>
  );
}

function DialogView({ req, close }: { req: Request; close: () => void }) {
  const [value, setValue] = useState(req.kind === 'ask' ? (req.initial ?? '') : '');
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const okBtn = useRef<HTMLButtonElement>(null);

  const cancel = useCallback(() => {
    if (req.kind === 'ask') req.resolve(null);
    else if (req.kind === 'confirm') req.resolve(false);
    else req.resolve();
    close();
  }, [req, close]);

  useEffect(() => {
    (input.current ?? okBtn.current)?.focus();
    input.current?.select();
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        cancel();
      }
    }
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [cancel]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (req.kind === 'ask') {
      if (!value.trim()) {
        setError('Enter a name first.');
        input.current?.focus();
        return;
      }
      req.resolve(value.trim());
    } else if (req.kind === 'confirm') req.resolve(true);
    else req.resolve();
    close();
  }

  const danger = req.kind === 'confirm' && req.danger;
  const okText = req.kind === 'notify' ? 'OK' : (req.confirmText ?? (req.kind === 'ask' ? 'SAVE' : 'CONFIRM'));

  return (
    <div className="dlg" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && cancel()}>
      <form className="dlg__panel" role={req.kind === 'ask' ? 'dialog' : 'alertdialog'} aria-modal="true" aria-labelledby="dlg-title" onSubmit={submit} noValidate>
        <h2 id="dlg-title" className="dlg__title">
          {req.title}
        </h2>

        {req.kind === 'ask' ? (
          <label className="dlg__field mono">
            {req.label ?? 'NAME'}
            <input
              ref={input}
              value={value}
              placeholder={req.placeholder}
              onChange={(e) => {
                setValue(e.target.value);
                setError('');
              }}
            />
          </label>
        ) : (
          req.message && <p className="dlg__msg">{req.message}</p>
        )}
        {req.kind === 'ask' && req.note && <p className="dlg__msg">{req.note}</p>}
        {error && (
          <p className="dlg__error" role="alert">
            {error}
          </p>
        )}

        <div className="dlg__actions mono">
          {req.kind === 'ask' && req.deleteLabel && (
            <button
              type="button"
              className="dlg__delete"
              onClick={() => {
                req.resolve(DELETE);
                close();
              }}
            >
              {req.deleteLabel}
            </button>
          )}
          {req.kind !== 'notify' && (
            <button type="button" className="btn" onClick={cancel}>
              CANCEL
            </button>
          )}
          <button ref={okBtn} type="submit" className={`btn ${danger ? 'btn--danger' : 'btn--accent'}`}>
            {okText}
          </button>
        </div>
      </form>
    </div>
  );
}
