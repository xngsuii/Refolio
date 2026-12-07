import { FirebaseError } from 'firebase/app';
import { sendPasswordResetEmail, signInWithEmailAndPassword } from 'firebase/auth';
import { useState, type FormEvent } from 'react';
import { auth } from '../lib/firebase';
import './LoginPage.css';

function message(err: unknown) {
  const code = err instanceof FirebaseError ? err.code : '';
  switch (code) {
    case 'auth/invalid-email':
      return 'That email address looks wrong.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email or password is incorrect.';
    case 'auth/too-many-requests':
      return 'Too many tries. Wait a moment, then try again.';
    case 'auth/network-request-failed':
      return "Couldn't reach Firebase. Check your connection.";
    default:
      return 'Something went wrong. Try again.';
  }
}

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setBusy(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  async function onReset() {
    setError('');
    setNotice('');
    if (!email.trim()) {
      setError('Enter your email first, then ask for a reset link.');
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setNotice('Reset link sent. Check your inbox.');
    } catch (err) {
      setError(message(err));
    }
  }

  return (
    <div className="login">
      <h1 className="outline-title login__title">
        DESIGN
        <br />
        ARCHIVE
      </h1>

      <form className="login__form" onSubmit={onSubmit} noValidate>
        <p className="mono login__meta">PRIVATE ARCHIVE · SIGN IN TO OPEN</p>

        <label className="login__field mono">
          EMAIL
          <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="login__field mono">
          PASSWORD
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        {error && (
          <p className="login__msg login__msg--error" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="login__msg" role="status">
            {notice}
          </p>
        )}

        <div className="login__actions">
          <button type="submit" className="btn btn--accent mono" disabled={busy}>
            {busy ? 'SIGNING IN…' : 'SIGN IN →'}
          </button>
          <button type="button" className="login__reset mono" onClick={onReset}>
            FORGOT PASSWORD
          </button>
        </div>
      </form>
    </div>
  );
}
