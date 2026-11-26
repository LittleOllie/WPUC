import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Wordmark } from '../../components/brand/Wordmark.tsx';
import { founderApi } from '../../founder/api.ts';
import { useEffect, useState } from 'react';

const ADMIN_EMAIL = 'littleollienft@gmail.com';

export function AdminShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [email, setEmail] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void founderApi<{ admin: boolean; email: string | null }>('/api/auth/session')
      .then((session) => setEmail(session.admin && session.email ? session.email : null))
      .catch(() => setEmail(null))
      .finally(() => setReady(true));
  }, []);

  if (!ready) return <p className="admin-opening">Opening the desk…</p>;
  if (!email) {
    return (
      <div className="admin-app">
        <MotionlessLogin onSuccess={setEmail} />
      </div>
    );
  }

  const onChapters = location.pathname === '/' || location.pathname.startsWith('/chapter/');
  return (
    <div className="admin-app">
      <div className="admin-wrap">
        <div className="admin-desk">
          <header className="admin-mast">
            <div className="admin-mast-start">
              <Wordmark />
              <nav className="admin-nav" aria-label="Founder HQ">
                <Link className={onChapters ? 'is-active' : undefined} to="/">Chapters</Link>
                <Link className={location.pathname === '/collections' ? 'is-active' : undefined} to="/collections">Collections</Link>
              </nav>
            </div>
            <div className="admin-signed-in">
              <p>Signed in as {email}</p>
              <button type="button" onClick={() => void founderApi('/api/admin/auth/logout', { method: 'POST' }).finally(() => setEmail(null))}>Log out</button>
            </div>
          </header>
          {children}
        </div>
      </div>
    </div>
  );
}

function MotionlessLogin({ onSuccess }: { onSuccess: (email: string) => void }) {
  return (
    <form
      className="admin-form admin-login"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        void founderApi<{ email: string }>('/api/admin/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email: String(form.get('email') ?? ''), password: String(form.get('password') ?? '') }),
        }).then((session) => onSuccess(session.email)).catch(() => undefined);
      }}
    >
      <Wordmark />
      <h1>FOUNDER HQ</h1>
      <label>Email <input name="email" type="email" defaultValue={ADMIN_EMAIL} required /></label>
      <label>Password <input name="password" type="password" autoComplete="current-password" required /></label>
      <button className="is-yellow" type="submit">SIGN IN</button>
    </form>
  );
}