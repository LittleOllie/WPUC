import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { Wordmark } from '../brand/Wordmark.tsx';
import { founderApi } from '../../founder/api.ts';
import { TextInput, Button } from './primitives.tsx';

const ADMIN_EMAIL = 'littleollienft@gmail.com';

export function useAdminSession() {
  const [email, setEmail] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void founderApi<{ admin: boolean; email: string | null }>('/api/auth/session')
      .then((session) => setEmail(session.admin && session.email ? session.email : null))
      .catch(() => setEmail(null))
      .finally(() => setReady(true));
  }, []);

  return { email, ready, setEmail };
}

export function AdminLayout({
  children,
  breadcrumb,
}: {
  children: ReactNode;
  breadcrumb?: ReactNode;
}) {
  const { email, ready, setEmail } = useAdminSession();
  const location = useLocation();

  if (!ready) return <p className="ui-loading">Loading Founder HQ…</p>;
  if (!email) {
    return (
      <div className="admin-app">
        <AdminLogin onSuccess={setEmail} />
      </div>
    );
  }

  const onChapters = location.pathname === '/' || location.pathname.startsWith('/chapter/');
  const onCollections = location.pathname.startsWith('/collections');

  return (
    <div className="admin-app">
      <div className="admin-wrap">
        <header className="ui-app-header">
          <div className="ui-app-header__brand">
            <Wordmark />
            <span className="ui-app-header__product">Founder HQ</span>
          </div>
          <nav className="ui-app-nav" aria-label="Primary">
            <Link className={onChapters ? 'is-active' : undefined} to="/">Chapters</Link>
            <Link className={onCollections ? 'is-active' : undefined} to="/collections">Collections</Link>
          </nav>
          <div className="ui-app-header__account">
            <span className="ui-app-header__email" title={email}>{email}</span>
            <Button
              variant="ghost"
              data-testid="admin-logout"
              onClick={() => void founderApi('/api/admin/auth/logout', { method: 'POST' }).finally(() => setEmail(null))}
            >
              Log out
            </Button>
          </div>
        </header>
        {breadcrumb ? <nav className="ui-breadcrumb" aria-label="Breadcrumb">{breadcrumb}</nav> : null}
        <main className="ui-main">{children}</main>
      </div>
    </div>
  );
}

function AdminLogin({ onSuccess }: { onSuccess: (email: string) => void }) {
  const [email, setEmail] = useState(ADMIN_EMAIL);
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const session = await founderApi<{ email: string }>('/api/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      onSuccess(session.email);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Incorrect email or password.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="ui-login" data-testid="admin-login" onSubmit={(event) => void submit(event)}>
      <Wordmark />
      <h1>Founder HQ</h1>
      <p className="ui-login__lede">Little Ollie Labs — private administration</p>
      <label className="ui-field">
        <span className="ui-field__label">Email</span>
        <TextInput name="username" type="email" autoComplete="username" value={email} data-testid="admin-email" onChange={(e) => setEmail(e.target.value)} required />
      </label>
      <label className="ui-field">
        <span className="ui-field__label">Password</span>
        <TextInput name="password" type="password" autoComplete="current-password" value={password} data-testid="admin-password" onChange={(e) => setPassword(e.target.value)} required />
      </label>
      {notice ? <p className="ui-banner ui-banner--error" role="alert">{notice}</p> : null}
      <Button type="submit" variant="primary" className="ui-login__submit" data-testid="admin-sign-in" disabled={busy}>
        {busy ? 'Signing in…' : 'Sign in'}
      </Button>
      <p className="ui-login__help">Founder holders do not sign in here.</p>
    </form>
  );
}