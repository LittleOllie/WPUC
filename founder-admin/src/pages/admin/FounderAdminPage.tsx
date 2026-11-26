import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Wordmark } from '../../components/brand/Wordmark.tsx';
import { Modal } from '../../components/ui/Modal.tsx';
import { founderApi, FounderApiError } from '../../founder/api.ts';
import { formatFounderNumber, formatNumberSpan, planNumbers } from '../../founder/format.ts';
import { ChapterConfiguration } from './ChapterConfiguration.tsx';
const ADMIN_EMAIL = 'littleollienft@gmail.com';

interface ChapterConfigCard {
  entryMethod: string;
  entryMethodLabel: string;
  applicationStatus: string;
  applicationStatusLabel: string;
  publicVisibility: string;
  shortDescription: string | null;
  longDescription: string | null;
  applicationOpensAt: string | null;
  applicationClosesAt: string | null;
  publicApplicationsEnabled: boolean;
}

interface ChapterCard {
  chapterNumber: number;
  title: string;
  startFounderNumber: number;
  endFounderNumber: number;
  capacity: number;
  status: string;
  defaultVerificationDays: number;
  candidates: number;
  allocated: number;
  verified: number;
  confirmed?: number;
  pending: number;
  expired: number;
  available: number;
  genesisUnused?: number;
  duplicates?: number;
  allocationStatusLabel?: string;
  config?: ChapterConfigCard | null;
}

interface CollectionBrief {
  id: string;
  displayName: string;
  eligibilityReady: boolean;
}

interface CandidateRow {
  id: string;
  walletAddress: string;
  displayName: string | null;
  discordHandle: string | null;
  xHandle: string | null;
  nominatedBy: string | null;
  source: string | null;
  status: string;
  createdAt: string;
}

interface AllocationRow {
  id: string;
  candidateId: string | null;
  founderNumber: number | null;
  walletAddress: string;
  status: string;
  allocatedAt: string;
  expiresAt: string | null;
  visitedAt: string | null;
  connectedAt: string | null;
  verifiedAt: string | null;
  confirmedAt?: string | null;
  confirmationMethod?: string | null;
  genesisEntitlementStatus: string;
}

interface Classified {
  line: number;
  input: { wallet: string; displayName?: string; discord?: string; x?: string; nominatedBy?: string; source?: string; notes?: string };
  issues: string[];
  detail: string | null;
}

type Tab = 'Overview' | 'Candidates' | 'Confirmed Founders' | 'Activity' | 'Configuration' | 'Settings';
type Decision = 'add' | 'skip' | 'anyway';

const CHAPTER_COPY: Record<string, string> = {
  locked: 'Founder allocation is locked. You can still prepare Chapter configuration.',
  draft: 'Manual curation is underway. Add candidates and confirm Founder places when you are ready.',
  collecting: 'Confirm Founder places as you decide who belongs in this chapter.',
  'check-in': 'Confirm Founder places as you decide who belongs in this chapter.',
  complete: 'This chapter is complete. Confirmed Founder numbers stay permanent.',
};

const ACTION_LABELS: Record<string, string> = {
  'founder-confirmed': 'Founder confirmed',
  'founder-number-assigned-manual': 'Specific Founder number confirmed',
  'allocation-created': 'Founder confirmed',
  'founder-number-reserved-manual': 'Specific Founder number confirmed',
  'allocation-revoked': 'Founder place revoked',
  'founder-number-released': 'Founder number released',
  'allocation-wallet-corrected': 'Wallet corrected',
  'founder-pass-confirmed': 'Founder confirmed',
  'founder-verified': 'Founder confirmed',
  'candidates-imported': 'Candidates added',
  'candidate-named': 'Name added',
  'candidate-removed': 'Candidate removed',
  'founder-removed': 'Founder removed',
  'founder-number-renumbered': 'Founder number moved up',
  'chapter-reopened': 'Chapter reopened',
  'chapter-opened': 'Chapter opened',
  'chapter-collecting': 'Collecting started',
  'chapter-check-in': 'Check-in opened',
  'chapter-window-updated': 'Check-in window saved',
  'chapter-completed': 'Chapter completed',
  'admin-login': 'Admin signed in',
  'admin-logout': 'Admin signed out',
  'admin-password-changed': 'Admin password changed',
};

function isConfirmedStatus(status: string) {
  return status === 'confirmed' || status === 'verified';
}

function StatusPill({ status, label }: { status: string; label?: string }) {
  const tone = isConfirmedStatus(status) ? 'confirmed' : status.replace(/[^a-z-]/g, '') || 'draft';
  const text = label ?? (isConfirmedStatus(status) ? 'CONFIRMED' : status);
  return <span className={`status-pill is-${tone}`}>{text}</span>;
}

const NAME_STORE = 'lo_founder_desk_names';

function rememberedName(wallet: string) {
  try {
    const saved = JSON.parse(localStorage.getItem(NAME_STORE) ?? '{}') as Record<string, string>;
    return saved[wallet.toLowerCase()] ?? '';
  } catch {
    return '';
  }
}

function rememberName(wallet: string, name: string) {
  try {
    const saved = JSON.parse(localStorage.getItem(NAME_STORE) ?? '{}') as Record<string, string>;
    const key = wallet.toLowerCase();
    if (name) saved[key] = name;
    else delete saved[key];
    localStorage.setItem(NAME_STORE, JSON.stringify(saved));
  } catch {
    // The name still stays in the field for this visit.
  }
}

function PersonName({ id, wallet, name, onSaved }: { id: string; wallet: string; name: string | null; onSaved: () => void }) {
  const [value, setValue] = useState(name || rememberedName(wallet));
  useEffect(() => {
    setValue(name || rememberedName(wallet));
  }, [name, wallet]);

  async function save() {
    const next = value.trim();
    const current = name || rememberedName(wallet);
    if (next === current) return;
    rememberName(wallet, next);
    try {
      await founderApi(`/api/admin/founders/candidates/${id}`, { method: 'POST', body: JSON.stringify({ displayName: next }) });
      onSaved();
    } catch {
      // Kept beside the wallet on this desk.
    }
  }

  return (
    <input
      className="name-field"
      aria-label={`Name for ${wallet}`}
      value={value}
      placeholder="Name"
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => void save()}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
    />
  );
}

function csvCell(value: string) {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

function shortWallet(value: string) {
  if (value.length < 12) return value;
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
}

function allocationPillLabel(card: ChapterCard) {
  const held = card.confirmed ?? card.verified;
  if (card.status === 'draft' && held > 0) return 'Manual curation';
  return card.allocationStatusLabel ?? card.status;
}

export function FounderAdminPage() {
  const chapterParam = useParams().chapter;
  return (
    <div className="admin-app">
      <div className="admin-wrap">
        {chapterParam ? <ChapterDesk chapterNumber={Number(chapterParam)} /> : <ProgrammeHome />}
      </div>
    </div>
  );
}

function useAdminAuth() {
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

function Gate({ children }: { children: ReactNode }) {
  const auth = useAdminAuth();
  const onChapter = Boolean(useParams().chapter);
  if (!auth.ready) return <p className="admin-opening">Opening the desk…</p>;
  if (!auth.email) return <AdminLogin onSuccess={auth.setEmail} />;
  return (
    <div className="admin-desk">
      <header className="admin-mast">
        <div className="admin-mast-start">
          {onChapter ? <Link className="admin-back" to="/">Back</Link> : null}
          <Wordmark />
          <nav className="admin-nav" aria-label="Founder HQ">
            <Link className={!onChapter ? 'is-active' : undefined} to="/">Chapters</Link>
            <Link className="admin-nav-collections" to="/collections">Collections</Link>
          </nav>
        </div>
        <div className="admin-signed-in">
          <p>Signed in as {auth.email}</p>
          <button
            type="button"
            data-testid="admin-logout"
            onClick={() => {
              void founderApi('/api/admin/auth/logout', { method: 'POST' }).finally(() => auth.setEmail(null));
            }}
          >
            Log out
          </button>
        </div>
      </header>
      {children}
    </div>
  );
}

function AdminLogin({ onSuccess }: { onSuccess: (email: string) => void }) {
  const [email, setEmail] = useState(ADMIN_EMAIL);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const session = await founderApi<{ email: string }>('/api/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setPassword('');
      onSuccess(session.email);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Incorrect email or password.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="admin-form admin-login" data-testid="admin-login" onSubmit={(event) => void submit(event)}>
      <Wordmark />
      <h1>FOUNDER HQ</h1>
      <p>Little Ollie Labs — private administration</p>
      <label>
        Email
        <input
          name="username"
          type="email"
          autoComplete="username"
          value={email}
          data-testid="admin-email"
          onChange={(event) => setEmail(event.target.value)}
          required
        />
      </label>
      <label>
        Password
        <span className="admin-password-row">
          <input
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            value={password}
            data-testid="admin-password"
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          <button type="button" aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)}>
            {showPassword ? 'Hide password' : 'Show password'}
          </button>
        </span>
      </label>
      {notice ? <p role="alert">{notice}</p> : null}
      <button className="is-yellow" type="submit" data-testid="admin-sign-in" disabled={busy}>SIGN IN</button>
      <p className="admin-login-help">Founder holders do not sign in here.</p>
    </form>
  );
}

function ProgrammeHome() {
  return (
    <Gate>
      <ProgrammeData />
    </Gate>
  );
}

function ProgrammeData() {
  const [cards, setCards] = useState<ChapterCard[]>([]);
  const [verified, setVerified] = useState(0);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void founderApi<{ verified: number; confirmed?: number; chapters: ChapterCard[] }>('/api/admin/founders/overview')
      .then((body) => {
        setVerified(body.confirmed ?? body.verified);
        setCards(body.chapters);
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'The programme could not be loaded.'));
  }, []);
  return (
    <>
      <header className="admin-titleblock">
        <p className="admin-kicker">FOUNDER PROGRAMME</p>
        <h1 data-testid="admin-summary">{verified.toLocaleString('en-US')} / 1,111 confirmed</h1>
        <p className="admin-lede">Eleven chapters. 1,111 Founder places. You confirm each person and wallet in Founder HQ.</p>
      </header>
      {error ? <p className="admin-alert" role="alert">{error}</p> : null}
      <section className="admin-chapters">
        <div className="admin-panel-head">
          <h2>Chapters</h2>
          <p>Open any chapter to manage candidates, configure future intake, or confirm Founder places.</p>
        </div>
        <div className="admin-grid">
          {cards.map((card) => <ChapterCardView key={card.chapterNumber} card={card} />)}
        </div>
      </section>
    </>
  );
}

function ChapterCardView({ card }: { card: ChapterCard }) {
  const span = `#${String(card.startFounderNumber).padStart(3, '0')}–#${String(card.endFounderNumber).padStart(3, '0')}`;
  const held = card.confirmed ?? card.verified;
  const open = card.available;
  const progress = card.capacity > 0 ? Math.min(100, Math.round((held / card.capacity) * 100)) : 0;
  const body = (
    <>
      <div className="chapter-card-top">
        <strong>Chapter {String(card.chapterNumber).padStart(2, '0')}</strong>
        <StatusPill status={card.status} label={allocationPillLabel(card)} />
      </div>
      <p className="chapter-title">{card.chapterNumber === 1 ? 'The First 101' : card.title}</p>
      <p className="chapter-span">{span}</p>
      <p className="chapter-progress">{held} confirmed · {open} remaining</p>
      <div className="meter" aria-hidden="true"><span style={{ width: `${progress}%` }} /></div>
      {card.config ? (
        <div className="chapter-card-badges">
          <span className="chapter-chip">{card.config.entryMethodLabel}</span>
          <span className="chapter-chip">Apps: {card.config.applicationStatusLabel}</span>
          {card.config.publicVisibility !== 'hidden' ? <span className="chapter-chip">Visibility: {card.config.publicVisibility}</span> : null}
        </div>
      ) : null}
      {card.status === 'locked' ? <p className="admin-note">Founder allocation locked · configuration available</p> : (
        <div className="chapter-stats">
          <span>Candidates {card.candidates}</span>
          <span>Confirmed {held}</span>
        </div>
      )}
    </>
  );
  const className = `admin-card${card.status === 'locked' ? ' is-locked' : ''}`;
  return <Link className={className} to={`/chapter/${card.chapterNumber}`}>{body}</Link>;
}

function ChapterDesk({ chapterNumber }: { chapterNumber: number }) {
  return (
    <Gate>
      <ChapterBody chapterNumber={chapterNumber} />
    </Gate>
  );
}

function ChapterBody({ chapterNumber }: { chapterNumber: number }) {
  const [tab, setTab] = useState<Tab>('Overview');
  const [detail, setDetail] = useState<{ chapter: ChapterCard; summary?: ChapterCard; config?: ChapterConfigCard | null; eligibleCollections?: CollectionBrief[]; candidates: CandidateRow[]; allocations: AllocationRow[]; activity: Array<{ id: string; actor: string; action: string; createdAt: string }> } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function reload() {
    const next = await founderApi<NonNullable<typeof detail>>(`/api/admin/founders/chapters/${chapterNumber}`);
    setDetail(next);
  }

  useEffect(() => {
    void reload().catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'This chapter could not be loaded.'));
  }, [chapterNumber]);

  const chapterTitle = detail ? (detail.chapter.chapterNumber === 1 ? 'The First 101' : detail.chapter.title) : 'Loading this chapter';
  return (
    <>
      <header className="admin-titleblock">
        <h1>Chapter {String(chapterNumber).padStart(2, '0')}</h1>
        <p className="admin-lede">
          {chapterTitle}
          {detail ? <> · <StatusPill status={detail.chapter.status} label={allocationPillLabel(detail.summary ?? detail.chapter)} /></> : null}
          {detail?.config ? <> · <span className="chapter-chip">{detail.config.applicationStatusLabel}</span></> : null}
        </p>
      </header>
      {error ? <p className="admin-alert" role="alert">{error}</p> : null}
      <div className="admin-tabs" role="tablist">
        {(['Overview', 'Candidates', 'Confirmed Founders', 'Configuration', 'Activity', 'Settings'] as Tab[]).map((name) => (
          <button key={name} type="button" role="tab" aria-selected={tab === name} onClick={() => setTab(name)}>{name}</button>
        ))}
      </div>
      {detail && tab === 'Overview' ? <Overview detail={detail} /> : null}
      {detail && tab === 'Candidates' ? <Candidates chapterNumber={chapterNumber} detail={detail} allocations={detail.allocations} onChange={() => void reload()} /> : null}
      {detail && tab === 'Confirmed Founders' ? <Places chapterNumber={chapterNumber} detail={detail} onChange={() => void reload()} /> : null}
      {detail && tab === 'Configuration' ? (
        <ChapterConfiguration
          chapterNumber={chapterNumber}
          title={detail.chapter.title}
          config={detail.config ?? detail.chapter.config ?? null}
          collectionIds={(detail.eligibleCollections ?? []).map((row) => row.id)}
          onChange={() => void reload()}
        />
      ) : null}
      {detail && tab === 'Activity' ? <Activity rows={detail.activity} /> : null}
      {detail && tab === 'Settings' ? <Settings chapterNumber={chapterNumber} detail={detail} onChange={() => void reload()} /> : null}
    </>
  );
}

function fillPassNumbers<T extends { number: number | null }>(rows: T[], start: number, end: number, reserved: Array<number | null> = []) {
  const taken = new Set<number>([...reserved, ...rows.map((row) => row.number)].filter((value): value is number => value != null));
  let cursor = start;
  function nextFree() {
    while (cursor <= end && taken.has(cursor)) cursor += 1;
    const value = cursor <= end ? cursor : end;
    taken.add(value);
    cursor = value + 1;
    return value;
  }
  return rows.map((row) => ({ ...row, number: row.number ?? nextFree() }));
}

function passPeople(detail: { chapter: ChapterCard; candidates: CandidateRow[]; allocations: AllocationRow[] }) {
  const live = detail.allocations.filter((row) => isConfirmedStatus(row.status));
  const fromCandidates = detail.candidates
    .filter((row) => row.status !== 'withdrawn' && row.status !== 'not-selected')
    .map((candidate) => ({
      key: candidate.id,
      allocationId: live.find((row) => row.candidateId === candidate.id)?.id ?? null,
      number: live.find((row) => row.candidateId === candidate.id)?.founderNumber ?? null,
      wallet: candidate.walletAddress,
      name: candidate.displayName || rememberedName(candidate.walletAddress) || candidate.discordHandle || candidate.xHandle || '',
    }));
  const listed = new Set(fromCandidates.map((row) => row.allocationId).filter((id): id is string => Boolean(id)));
  const extras = live.filter((row) => !listed.has(row.id)).map((row) => {
    const candidate = detail.candidates.find((item) => item.id === row.candidateId);
    return {
      key: row.id,
      allocationId: row.id,
      number: row.founderNumber,
      wallet: row.walletAddress,
      name: candidate?.displayName || rememberedName(row.walletAddress) || candidate?.discordHandle || candidate?.xHandle || '',
    };
  });
  return fillPassNumbers([...fromCandidates, ...extras], detail.chapter.startFounderNumber, detail.chapter.endFounderNumber).sort((left, right) => left.number - right.number);
}

function Overview({ detail }: { detail: { chapter: ChapterCard; summary?: ChapterCard; config?: ChapterConfigCard | null; candidates?: CandidateRow[]; allocations?: AllocationRow[] } }) {
  const summary = detail.summary ?? detail.chapter;
  const confirmed = summary.confirmed ?? summary.verified;
  const remaining = summary.available;
  const complete = confirmed === summary.capacity;
  const chapterName = detail.chapter.chapterNumber === 1 ? 'ONE' : String(detail.chapter.chapterNumber).padStart(2, '0');
  const stats = [
    ['candidates', 'Candidates', summary.candidates],
    ['verified', 'Confirmed', confirmed],
    ['remaining', 'Remaining', remaining],
    ['genesis', 'Genesis entitlements', summary.genesisUnused ?? confirmed],
    ['duplicates', 'Duplicate wallets', summary.duplicates ?? 0],
  ] as const;
  const steps = [
    { label: 'Add candidates', done: summary.candidates > 0, hint: 'Build the pool before you confirm anyone.' },
    { label: 'Confirm Founder places', done: confirmed > 0, hint: 'The lowest open number is assigned when you confirm.' },
    { label: 'Fill the chapter', done: complete, hint: 'Confirmed Founder numbers stay with that wallet.' },
  ];
  return (
    <section className="admin-stack">
      <div className="admin-panel admin-hero">
        <p className="admin-kicker">{complete ? `CHAPTER ${chapterName} COMPLETE` : 'CHAPTER PROGRESS'}</p>
        <h2>{confirmed} / {summary.capacity} confirmed</h2>
        <p>{CHAPTER_COPY[detail.chapter.status] ?? 'Add candidates, choose who belongs in this chapter, and confirm Founder places.'}</p>
        {(detail.config ?? detail.summary?.config) ? (
          <div className="chapter-card-badges">
            <span className="chapter-chip">{(detail.config ?? detail.summary?.config)!.entryMethodLabel}</span>
            <span className="chapter-chip">Applications: {(detail.config ?? detail.summary?.config)!.applicationStatusLabel}</span>
            <span className="chapter-chip">Allocation: {allocationPillLabel(detail.summary ?? detail.chapter)}</span>
          </div>
        ) : null}
      </div>
      <div className="stat-grid">
        {stats.map(([tone, label, value]) => (
          <article key={tone} className={`stat-tile is-${tone}`}>
            <span>{label}</span>
            <strong>{value}</strong>
          </article>
        ))}
      </div>
      <div className="admin-panel">
        <div className="admin-panel-head">
          <h2>Next actions</h2>
          <p>A short read of where this chapter stands.</p>
        </div>
        <ol className="desk-steps">
          {steps.map((step) => (
            <li key={step.label} className={step.done ? 'is-done' : undefined}>
              <strong>{step.label}</strong>
              <span>{step.done ? 'Done' : 'Still open'}</span>
              <p>{step.hint}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Candidates({ chapterNumber, detail, allocations, onChange }: { chapterNumber: number; detail: { chapter: ChapterCard; candidates: CandidateRow[] }; allocations: AllocationRow[]; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const [anyway, setAnyway] = useState(false);
  const [pairs, setPairs] = useState<Array<{ name: string; wallet: string }>>([{ name: '', wallet: '' }]);
  const [preview, setPreview] = useState<{ rows: number; valid: number; duplicates: number; invalid: number; classified: Classified[] } | null>(null);
  const [decisions, setDecisions] = useState<Record<number, Decision>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const locked = detail.chapter.status === 'locked' || detail.chapter.status === 'complete';

  async function addOne(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await founderApi(`/api/admin/founders/chapters/${chapterNumber}/candidates`, {
        method: 'POST',
        body: JSON.stringify({ rows: [{
          wallet: String(form.get('wallet') ?? ''),
          displayName: String(form.get('displayName') ?? ''),
          discord: String(form.get('discord') ?? ''),
          x: String(form.get('x') ?? ''),
          nominatedBy: String(form.get('nominatedBy') ?? ''),
          source: String(form.get('source') ?? ''),
          notes: String(form.get('notes') ?? ''),
          decision: 'add',
          allowDuplicate: anyway,
        }] }),
      });
      setAnyway(false);
      setOpen(false);
      onChange();
    } catch (error) {
      if (error instanceof FounderApiError && error.data.needsConfirm) setAnyway(true);
      setNotice(error instanceof Error ? error.message : 'That candidate was not added.');
    }
  }

  function changePair(index: number, field: 'name' | 'wallet', value: string) {
    setPreview(null);
    setPairs((current) => {
      const next = current.map((row, item) => item === index ? { ...row, [field]: value } : row);
      const last = next[next.length - 1];
      if (last && (last.name.trim() || last.wallet.trim())) next.push({ name: '', wallet: '' });
      return next;
    });
  }

  function fillPairs(raw: string) {
    const parsed = raw.split(/\r?\n/).flatMap((line) => {
      const trimmed = line.trim();
      if (!trimmed || /^name\s*,\s*wallet/i.test(trimmed)) return [];
      const found = trimmed.match(/0x[a-fA-F0-9]{40}/);
      if (!found || found.index == null) return [{ name: trimmed, wallet: '' }];
      const name = trimmed.slice(0, found.index).replace(/[,\s]+$/g, '').trim();
      return [{ name, wallet: found[0] }];
    });
    setPairs(parsed.length > 0 ? [...parsed, { name: '', wallet: '' }] : [{ name: '', wallet: '' }]);
    setPreview(null);
  }

  async function runPreview() {
    const filled = pairs.filter((row) => row.wallet.trim() || row.name.trim());
    const body = await founderApi<{ rows: number; valid: number; duplicates: number; invalid: number; classified: Classified[] }>(`/api/admin/founders/chapters/${chapterNumber}/candidates/preview`, {
      method: 'POST',
      body: JSON.stringify({ text: ['name,wallet', ...filled.map((row) => `${csvCell(row.name.trim())},${row.wallet.trim()}`)].join('\n') }),
    });
    setPreview(body);
    const next: Record<number, Decision> = {};
    for (const row of body.classified) next[row.line] = row.issues.length ? 'skip' : 'add';
    setDecisions(next);
  }

  async function commit() {
    if (!preview) return;
    await founderApi(`/api/admin/founders/chapters/${chapterNumber}/candidates`, {
      method: 'POST',
      body: JSON.stringify({
        rows: preview.classified.map((row) => ({
          ...row.input,
          decision: decisions[row.line] === 'skip' || row.issues.includes('invalid') ? 'skip' : 'add',
          allowDuplicate: decisions[row.line] === 'anyway',
        })),
      }),
    });
    setPreview(null);
    setPairs([{ name: '', wallet: '' }]);
    onChange();
  }

  return (
    <section className="admin-stack">
      <div className="admin-actions">
        <button type="button" className="is-yellow" disabled={locked} onClick={() => setOpen((value) => !value)}>Add Candidate</button>
      </div>
      {open ? (
        <form className="admin-form" onSubmit={(event) => void addOne(event)}>
          <div className="admin-panel-head">
            <h2>Add one candidate</h2>
            <p>Name, then their wallet.</p>
          </div>
          <div className="pair-row">
            <label>Name<input name="displayName" placeholder="Name" /></label>
            <label>Wallet address<input name="wallet" placeholder="0x..." required /></label>
          </div>
          <details className="admin-advanced">
            <summary>More details</summary>
            <div className="form-grid">
              <label>Discord<input name="discord" /></label>
              <label>X<input name="x" /></label>
              <label>Nominated by<input name="nominatedBy" /></label>
              <label>Source<input name="source" /></label>
            </div>
            <label>Private notes<textarea name="notes" /></label>
          </details>
          <button className="is-yellow" type="submit" data-testid="admin-add-candidate">{anyway ? 'Add anyway' : `ADD TO CHAPTER ${String(chapterNumber).padStart(2, '0')}`}</button>
        </form>
      ) : null}
      <section className="admin-panel bulk-add">
        <div className="admin-panel-head">
          <h2>Bulk add</h2>
          <p>Name in one box. Wallet in the box beside it.</p>
        </div>
        <div className="pair-head" aria-hidden="true"><span>Name</span><span>Wallet</span></div>
        <div className="pair-list">
          {pairs.map((row, index) => (
            <div className="pair-row" key={index}>
              <input aria-label={`Name ${index + 1}`} placeholder="Name" value={row.name} onChange={(event) => changePair(index, 'name', event.target.value)} />
              <input aria-label={`Wallet ${index + 1}`} placeholder="0x..." value={row.wallet} spellCheck={false} onChange={(event) => changePair(index, 'wallet', event.target.value)} />
            </div>
          ))}
        </div>
        <details className="admin-advanced">
          <summary>Paste a list</summary>
          <textarea className="bulk-paste" rows={4} placeholder={'Pip, 0x...\nNova, 0x...'} onChange={(event) => fillPairs(event.target.value)} />
          <label className="file-row">CSV file<input type="file" accept=".csv,text/csv,text/plain" onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            void file.text().then(fillPairs);
          }} /></label>
        </details>
        <div className="admin-actions">
          <button type="button" disabled={locked} onClick={() => void runPreview()}>Preview</button>
        </div>
        {preview ? (
          <>
            <div className="preview-counts">
              <span>{preview.rows} rows</span>
              <span>{preview.valid} valid wallets</span>
              <span>{preview.duplicates} duplicates</span>
              <span>{preview.invalid} invalid</span>
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <tbody>
                  {preview.classified.map((row) => (
                    <tr key={row.line}>
                      <td>{row.input.displayName || '—'}</td>
                      <td>{row.input.wallet}</td>
                      <td>{row.detail ?? (row.issues.length ? row.issues.join(', ') : 'Ready')}</td>
                      <td>
                        <select value={decisions[row.line] ?? 'skip'} onChange={(event) => setDecisions((current) => ({ ...current, [row.line]: event.target.value as Decision }))}>
                          <option value="skip">Skip duplicate</option>
                          {row.issues.length === 0 ? <option value="add">Add</option> : null}
                          {row.issues.length > 0 && !row.issues.includes('invalid') ? <option value="anyway">Add anyway</option> : null}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button type="button" className="is-yellow" onClick={() => void commit()}>Add the selected wallets</button>
          </>
        ) : null}
      </section>
      {notice ? <p className="admin-alert" role="alert">{notice}</p> : null}
      <CandidateTable chapterNumber={chapterNumber} rows={detail.candidates} allocations={allocations} locked={locked} onChange={onChange} />
    </section>
  );
}

function CandidateTable({ chapterNumber, rows, locked, onChange }: { chapterNumber: number; rows: CandidateRow[]; allocations: AllocationRow[]; locked: boolean; onChange: () => void }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [advanced, setAdvanced] = useState(false);
  const [manual, setManual] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function toggle(id: string) {
    setPicked((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  function toggleAll(poolIds: string[]) {
    setPicked((current) => {
      const allOn = poolIds.length > 0 && poolIds.every((id) => current.includes(id));
      return allOn ? [] : poolIds;
    });
  }

  async function removeSelected() {
    const count = picked.length;
    const label = count === 1 ? 'this candidate' : `these ${count} candidates`;
    if (!window.confirm(`Remove ${label} from the pool? This does not affect confirmed Founders.`)) return;
    try {
      await founderApi('/api/admin/founders/candidates/remove', {
        method: 'POST',
        body: JSON.stringify({ candidateIds: picked, confirm: true }),
      });
      setPicked([]);
      onChange();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Those candidates were not removed.');
    }
  }

  async function removeOne(candidateId: string, name: string) {
    if (!window.confirm(`Remove ${name || 'this candidate'} from the pool?`)) return;
    try {
      await founderApi('/api/admin/founders/candidates/remove', {
        method: 'POST',
        body: JSON.stringify({ candidateIds: [candidateId], confirm: true }),
      });
      setPicked((current) => current.filter((id) => id !== candidateId));
      onChange();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'That candidate was not removed.');
    }
  }

  async function allocate(confirmExisting = false) {
    try {
      const founderNumber = advanced && picked.length === 1 && manual ? Number(manual) : undefined;
      await founderApi(`/api/admin/founders/chapters/${chapterNumber}/allocate`, {
        method: 'POST',
        body: JSON.stringify({ candidateIds: picked, confirmExisting, founderNumber }),
      });
      setPicked([]);
      setConfirm(false);
      setWarning(null);
      onChange();
    } catch (error) {
      if (error instanceof FounderApiError && error.data.needsConfirm) {
        setWarning(error.message);
        setConfirm(true);
        return;
      }
      setNotice(error instanceof Error ? error.message : 'Those Founder places were not confirmed.');
    }
  }

  const pool = rows.filter((row) => row.status === 'candidate');
  const [poolOpen, setPoolOpen] = useState(pool.length > 0);
  useEffect(() => {
    if (pool.length > 0) setPoolOpen(true);
  }, [pool.length]);
  const listed = pool
    .map((row) => ({ row }))
    .sort((left, right) => (left.row.displayName ?? left.row.walletAddress).localeCompare(right.row.displayName ?? right.row.walletAddress));

  const poolIds = listed.map(({ row }) => row.id);
  const allSelected = poolIds.length > 0 && poolIds.every((id) => picked.includes(id));
  const someSelected = picked.length > 0 && !allSelected;
  const poolLabel = pool.length === 0 ? 'No one awaiting a decision' : `${pool.length} awaiting confirmation`;
  return (
    <details className="admin-panel pool-fold" open={poolOpen} onToggle={(event) => setPoolOpen(event.currentTarget.open)}>
      <summary>
        <strong>Candidate pool</strong>
        <span>{poolLabel}</span>
      </summary>
      <div className="pool-body">
      {pool.length === 0 ? (
        <div className="empty-state">
          <strong>No candidates awaiting a decision.</strong>
          <p>Add one wallet, or use Bulk add to bring in a list. Confirmed Founders appear on Founder Places.</p>
        </div>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    checked={allSelected}
                    disabled={locked}
                    aria-label="Select all candidates"
                    ref={(element) => {
                      if (element) element.indeterminate = someSelected;
                    }}
                    onChange={() => toggleAll(poolIds)}
                  />
                </th>
                <th>Person</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {listed.map(({ row }) => (
                <tr key={row.id}>
                  <td><input type="checkbox" checked={picked.includes(row.id)} onChange={() => toggle(row.id)} aria-label={`Select ${row.walletAddress}`} /></td>
                  <td>
                    <div className="person-cell">
                      <PersonName id={row.id} wallet={row.walletAddress} name={row.displayName} onSaved={onChange} />
                      <code className="wallet-chip">
                        <span aria-hidden="true">{shortWallet(row.walletAddress)}</span>
                        <span className="visually-hidden">{row.walletAddress}</span>
                      </code>
                    </div>
                  </td>
                  <td>
                    <details className="row-more">
                      <summary>Details</summary>
                      <p>{row.displayName || 'No display name'}</p>
                      <p>{row.discordHandle ? `Discord ${row.discordHandle}` : 'No Discord name'}</p>
                      <p>{row.nominatedBy ? `Nominated by ${row.nominatedBy}` : 'No nomination note'}</p>
                      <StatusPill status={row.status} />
                    </details>
                    <details className="row-more">
                      <summary>Advanced</summary>
                      <p className="admin-note">Remove someone still being considered. Confirmed Founders stay on Founder Places.</p>
                      <button type="button" className="is-danger" disabled={locked} onClick={() => void removeOne(row.id, row.displayName || shortWallet(row.walletAddress))}>
                        REMOVE
                      </button>
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="admin-actions">
        <button type="button" className="is-yellow" disabled={locked || picked.length === 0} onClick={() => setConfirm(true)}>Confirm Founder Place</button>
      </div>
      <details className="admin-advanced">
        <summary>Advanced</summary>
        <label className="admin-inline">Confirm a specific available number
          <input value={manual} onChange={(event) => { setManual(event.target.value); setAdvanced(true); }} inputMode="numeric" />
        </label>
        <p className="admin-note">Manual numbers are for special cases such as Founder #001. The usual path takes the lowest open number.</p>
        <div className="admin-actions">
          <button type="button" className="is-danger" disabled={locked || picked.length === 0} onClick={() => void removeSelected()}>
            {picked.length === 0 ? 'REMOVE selected' : picked.length === 1 ? 'REMOVE selected candidate' : `REMOVE ${picked.length} selected`}
          </button>
        </div>
        <p className="admin-note">Removes people from the candidate pool only. Confirmed Founders stay on Founder Places.</p>
      </details>
      {notice ? <p className="admin-alert" role="alert">{notice}</p> : null}
      </div>
      <Modal open={confirm} title="Confirm Founder Place" onClose={() => setConfirm(false)}>
        <AllocationPreview
          chapterNumber={chapterNumber}
          count={picked.length}
          manual={advanced && manual ? Number(manual) : undefined}
          warning={warning}
          onAllocate={() => void allocate(Boolean(warning))}
          onCancel={() => setConfirm(false)}
        />
      </Modal>
    </details>
  );
}

function AllocationPreview({ chapterNumber, count, manual, warning, onAllocate, onCancel }: { chapterNumber: number; count: number; manual?: number; warning: string | null; onAllocate: () => void; onCancel: () => void }) {
  const [label, setLabel] = useState('');
  const chapterTitle = chapterNumber === 1 ? 'Chapter 01 — The First 101' : `Chapter ${String(chapterNumber).padStart(2, '0')}`;
  useEffect(() => {
    void founderApi<{ chapter: ChapterCard; allocations: AllocationRow[] }>(`/api/admin/founders/chapters/${chapterNumber}`).then((detail) => {
      const taken = detail.allocations.filter((row) => isConfirmedStatus(row.status)).map((row) => row.founderNumber).filter((value): value is number => value != null);
      const numbers = manual ? [manual] : planNumbers(detail.chapter.startFounderNumber, detail.chapter.endFounderNumber, taken, count);
      setLabel(formatNumberSpan(numbers));
    }).catch(() => undefined);
  }, [chapterNumber, count, manual]);
  const confirmLabel = count === 1 && label ? `CONFIRM FOUNDER ${label.split('–')[0]?.trim() || label}` : `CONFIRM ${count} FOUNDERS`;
  return (
    <div>
      {warning ? <p className="admin-warn">⚠ {warning}</p> : null}
      <p>You are about to confirm {count} Founder {count === 1 ? 'place' : 'places'} in {chapterTitle}.</p>
      <p>Founder numbers: {label || '…'}</p>
      <p>Once confirmed, each Founder number is permanent for that wallet.</p>
      <div className="admin-actions">
        <button type="button" onClick={onCancel}>Cancel</button>
        <button type="button" className="is-pink" data-testid="admin-allocate" onClick={onAllocate}>
          {warning ? 'Confirm another Founder place anyway' : confirmLabel}
        </button>
      </div>
    </div>
  );
}

function Places({ chapterNumber: _chapterNumber, detail, onChange }: { chapterNumber: number; detail: { chapter: ChapterCard; candidates: CandidateRow[]; allocations: AllocationRow[] }; onChange: () => void }) {
  void _chapterNumber;
  const [filter, setFilter] = useState('confirmed');
  const [notice, setNotice] = useState<string | null>(null);
  const locked = detail.chapter.status === 'locked';
  const counts = useMemo(() => {
    const wallets = new Map<string, number>();
    for (const row of detail.allocations.filter((item) => isConfirmedStatus(item.status))) {
      wallets.set(row.walletAddress.toLowerCase(), (wallets.get(row.walletAddress.toLowerCase()) ?? 0) + 1);
    }
    return wallets;
  }, [detail.allocations]);
  const rows = detail.allocations
    .filter((row) => isConfirmedStatus(row.status))
    .filter((row) => filter !== 'duplicate' || (counts.get(row.walletAddress.toLowerCase()) ?? 0) > 1)
    .sort((left, right) => (left.founderNumber ?? 9999) - (right.founderNumber ?? 9999));

  async function removeFounder(allocationId: string, founderNumber: number) {
    const label = formatFounderNumber(founderNumber);
    if (!window.confirm(`Remove ${label} from this chapter? Everyone with a higher Founder number will move up one place.`)) return;
    try {
      await founderApi(`/api/admin/founders/allocations/${allocationId}/remove`, {
        method: 'POST',
        body: JSON.stringify({ confirm: true }),
      });
      onChange();
    } catch (error) {
      const message = error instanceof FounderApiError && error.status === 404
        ? 'The Founder API is out of date. From the holder-app folder, stop and run npm run founder:dev again, then refresh this page.'
        : error instanceof Error ? error.message : 'That Founder was not removed.';
      setNotice(message);
    }
  }

  async function correctWallet(allocationId: string) {
    const wallet = window.prompt('Corrected wallet address (this is audited and does not change the Founder number)');
    if (!wallet) return;
    if (!window.confirm('Save this wallet correction?')) return;
    try {
      await founderApi(`/api/admin/founders/allocations/${allocationId}/wallet`, { method: 'POST', body: JSON.stringify({ wallet }) });
      onChange();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'That wallet was not saved.');
    }
  }

  return (
    <section className="admin-panel">
      <div className="admin-panel-head">
        <h2>Confirmed Founders</h2>
        <p>The permanent register for this chapter.</p>
      </div>
      <div className="admin-toolbar">
        <label className="admin-inline">Show
          <select value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="confirmed">All confirmed</option>
            <option value="duplicate">Duplicate wallet</option>
          </select>
        </label>
        <p className="admin-note">{rows.length} {rows.length === 1 ? 'Founder' : 'Founders'} in this view</p>
      </div>
      {notice ? <p className="admin-alert" role="alert">{notice}</p> : null}
      {rows.length === 0 ? (
        <div className="empty-state">
          <strong>No confirmed Founders yet.</strong>
          <p>Confirm someone from Candidates and they appear here with a permanent Founder number.</p>
        </div>
      ) : (
        <div className="admin-table-wrap pass-table">
          <table className="admin-table">
            <thead>
              <tr><th>Founder #</th><th>Name / handle</th><th>Wallet</th><th>Confirmed</th><th>Nominated by</th><th>Genesis</th><th /></tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const candidate = detail.candidates.find((item) => item.id === row.candidateId);
                const name = candidate?.displayName || rememberedName(row.walletAddress) || candidate?.discordHandle || candidate?.xHandle || '—';
                const confirmedAt = row.confirmedAt ?? row.verifiedAt ?? row.allocatedAt;
                return (
                  <tr key={row.id} data-allocation-id={row.id} data-testid="founder-place-row">
                    <td className="pool-number">{row.founderNumber ? formatFounderNumber(row.founderNumber) : '—'}</td>
                    <td className="pass-name">{name}</td>
                    <td>
                      <code className="wallet-chip" title={row.walletAddress}>
                        <span aria-hidden="true">{shortWallet(row.walletAddress)}</span>
                        <span className="visually-hidden">{row.walletAddress}</span>
                      </code>
                    </td>
                    <td>{confirmedAt ? stamp(confirmedAt) : '—'}</td>
                    <td>{candidate?.nominatedBy || '—'}</td>
                    <td>{row.genesisEntitlementStatus}</td>
                    <td>
                      <StatusPill status="confirmed" />
                      <details className="row-more">
                        <summary>Advanced</summary>
                        <p className="admin-note">Correct details, or remove this Founder and move everyone above up one number.</p>
                        <button type="button" onClick={() => void correctWallet(row.id)}>Correct wallet</button>
                        {row.founderNumber ? (
                          <button type="button" className="is-danger" disabled={locked} onClick={() => void removeFounder(row.id, row.founderNumber!)}>
                            REMOVE {formatFounderNumber(row.founderNumber)}
                          </button>
                        ) : null}
                      </details>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Activity({ rows }: { rows: Array<{ id: string; actor: string; action: string; createdAt: string }> }) {
  return (
    <section className="admin-panel">
      <div className="admin-panel-head">
        <h2>Activity</h2>
        <p>A log of candidates, confirmations, and admin changes on this chapter.</p>
      </div>
      {rows.length === 0 ? (
        <div className="empty-state">
          <strong>No activity yet</strong>
          <p>Activity appears as candidates are added and Founder places are confirmed.</p>
        </div>
      ) : (
        <ol className="activity-feed">
          {rows.map((row) => (
            <li key={row.id}>
              <strong>{ACTION_LABELS[row.action] ?? row.action}</strong>
              <span>{row.actor}</span>
              <time dateTime={row.createdAt}>{stamp(row.createdAt)}</time>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Settings({ chapterNumber, detail, onChange }: { chapterNumber: number; detail: { chapter: ChapterCard; summary?: ChapterCard; candidates: CandidateRow[]; allocations: AllocationRow[] }; onChange: () => void }) {
  const [confirm, setConfirm] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const next: Record<string, string> = { locked: 'draft', draft: 'collecting', collecting: 'check-in', 'check-in': 'complete' };
  const labels: Record<string, string> = {
    draft: 'Open chapter for Founder selection',
    collecting: 'Mark chapter open',
    'check-in': 'Mark chapter open',
    complete: 'Mark chapter complete',
  };
  const target = next[detail.chapter.status];
  const confirmed = detail.summary?.confirmed ?? detail.summary?.verified ?? 0;

  async function transition() {
    if (!target) return;
    try {
      await founderApi(`/api/admin/founders/chapters/${chapterNumber}/transition`, { method: 'POST', body: JSON.stringify({ to: target, confirm: true }) });
      setConfirm(null);
      onChange();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'The chapter was not changed.');
    }
  }

  return (
    <section className="admin-stack">
      <div className="admin-panel">
        <div className="admin-panel-head">
          <h2>Founder list</h2>
          <p>Download display names, wallets, and confirmed Founder numbers for this chapter.</p>
        </div>
        <div className="admin-actions">
          <button type="button" className="is-yellow" onClick={() => downloadFounderList(chapterNumber, passPeople(detail))}>Export Founder list</button>
        </div>
      </div>
      <div className="admin-panel">
        <div className="admin-panel-head">
          <h2>Chapter lifecycle</h2>
          <p>Open a chapter when you are ready to confirm Founder places. The next chapter stays locked until you open it.</p>
        </div>
        {target ? <button type="button" className="is-yellow" onClick={() => setConfirm(target)}>{labels[target]}</button> : <p>This chapter is complete. The next chapter stays locked until you open it.</p>}
        {detail.chapter.status !== 'complete' && confirmed !== detail.chapter.capacity ? <p className="admin-note">A chapter completes when 101 Founder places are confirmed ({confirmed} / {detail.chapter.capacity} now).</p> : null}
      </div>
      <div className="admin-panel">
        <div className="admin-panel-head">
          <h2>Exports</h2>
          <p>Download admin records for this chapter.</p>
        </div>
        <div className="admin-actions">
          {['candidates', 'confirmed', 'allocations', 'summary'].map((kind) => (
            <button key={kind} type="button" onClick={() => void download(chapterNumber, kind)}>Export {kind}</button>
          ))}
        </div>
      </div>
      {notice ? <p className="admin-alert" role="alert">{notice}</p> : null}
      <Modal open={Boolean(confirm)} title="Change this chapter?" onClose={() => setConfirm(null)}>
        <p>This is a deliberate chapter change. It does not open the next chapter, and it does not confirm Founder places by itself.</p>
        <button type="button" className="is-pink" onClick={() => void transition()}>Confirm</button>
      </Modal>
    </section>
  );
}

function stamp(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function downloadFounderList(chapterNumber: number, people: Array<{ number: number; name: string; wallet: string }>) {
  const lines = ['founder_number,display_name,wallet', ...people.map((row) => [row.number, csvCell(row.name), row.wallet].join(','))];
  const blob = new Blob([`${lines.join('\n')}\n`], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `chapter-${chapterNumber}-founders.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

async function download(chapterNumber: number, kind: string) {
  const response = await fetch(`/api/admin/founders/chapters/${chapterNumber}/export?kind=${kind}`, { credentials: 'include' });
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `chapter-${chapterNumber}-${kind}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
