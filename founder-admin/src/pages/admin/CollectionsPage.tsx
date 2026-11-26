import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AdminShell } from './AdminShell.tsx';
import { founderApi } from '../../founder/api.ts';

interface ChapterRef {
  chapterNumber: number;
  title: string;
}

interface CollectionRow {
  id: string;
  slug: string;
  displayName: string;
  chainId: number | null;
  contractAddress: string | null;
  tokenStandard: string | null;
  enabled: boolean;
  verified: boolean;
  communityGroup: string | null;
  artworkRef: string | null;
  displayColour: string | null;
  displayOrder: number;
  partnershipPermission: string | null;
  privateNotes: string | null;
  eligibilityReady: boolean;
  chapters: ChapterRef[];
}

const CHAIN_PRESETS: Array<{ id: number; label: string }> = [
  { id: 1, label: 'Ethereum mainnet (1)' },
  { id: 8453, label: 'Base (8453)' },
  { id: 10, label: 'Optimism (10)' },
  { id: 42161, label: 'Arbitrum One (42161)' },
];

const PARTNERSHIP_OPTIONS = [
  ['unverified', 'Not approved (default)'],
  ['pending', 'Permission pending'],
  ['approved', 'Official collaboration approved'],
  ['not_applicable', 'Not a partnership collection'],
] as const;

function contractStatus(row: CollectionRow) {
  if (!row.contractAddress) return 'No contract';
  if (!row.chainId || !row.tokenStandard) return 'Incomplete chain setup';
  return 'Contract fields set (not verified)';
}

function shortAddress(value: string | null) {
  if (!value) return '—';
  if (value.length < 14) return value;
  return `${value.slice(0, 8)}…${value.slice(-4)}`;
}

function partnershipLabel(value: string | null) {
  return PARTNERSHIP_OPTIONS.find(([id]) => id === value)?.[1] ?? value ?? 'Not set';
}

export function CollectionsPage() {
  const [rows, setRows] = useState<CollectionRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);

  async function reload() {
    const body = await founderApi<{ collections: CollectionRow[] }>('/api/admin/founders/collections');
    setRows(body.collections);
  }

  useEffect(() => {
    void reload().catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Collections could not be loaded.'));
  }, []);

  async function addDraft() {
    setNotice(null);
    try {
      await founderApi('/api/admin/founders/collections', { method: 'POST', body: JSON.stringify({ displayName: name }) });
      setName('');
      await reload();
      setNotice('Draft collection added. It stays inactive until you verify the contract and enable it.');
    } catch (reason: unknown) {
      setNotice(reason instanceof Error ? reason.message : 'The collection was not saved.');
    }
  }

  const editing = rows.find((row) => row.id === editingId) ?? null;

  return (
    <AdminShell>
      <header className="admin-titleblock">
        <p className="admin-kicker">ELIGIBLE COLLECTIONS</p>
        <h1>Collection catalogue</h1>
        <p className="admin-lede">
          Prepare NFT communities for future Chapter access. <strong>Contract verified</strong> and{' '}
          <strong>official collaboration</strong> are separate — eligibility does not imply a partnership.
        </p>
      </header>
      {error ? <p className="admin-alert" role="alert">{error}</p> : null}
      {notice ? <p className="admin-alert" role="alert">{notice}</p> : null}

      <section className="admin-panel">
        <div className="admin-panel-head">
          <h2>Add draft collection</h2>
          <p>New records start inactive and unverified. Do not enter real contracts until Simon approves.</p>
        </div>
        <label>
          Display name
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Project name" />
        </label>
        <div className="admin-actions">
          <button type="button" className="is-yellow" disabled={!name.trim()} onClick={() => void addDraft()}>
            Add draft
          </button>
        </div>
      </section>

      <section className="admin-stack collection-grid">
        {rows.map((row) => (
          <article key={row.id} className={`admin-panel collection-card${editingId === row.id ? ' is-editing' : ''}`}>
            <CollectionCardSummary
              row={row}
              onEdit={() => {
                setEditingId(row.id);
                setNotice(null);
              }}
            />
          </article>
        ))}
      </section>

      {editing ? (
        <CollectionEditor
          row={editing}
          onClose={() => setEditingId(null)}
          onSaved={async (message) => {
            setNotice(message);
            setEditingId(null);
            await reload();
          }}
          onFailed={(message) => setNotice(message)}
        />
      ) : null}

      <p className="admin-note">
        Assign collections inside each Chapter → Configuration tab.{' '}
        <Link to="/">Back to Chapters</Link>
      </p>
    </AdminShell>
  );
}

function CollectionCardSummary({ row, onEdit }: { row: CollectionRow; onEdit: () => void }) {
  return (
    <>
      <div className="collection-card-head">
        <div>
          <h2>{row.displayName}</h2>
          <p className="admin-note">/{row.slug}</p>
        </div>
        <button type="button" className="is-yellow" onClick={onEdit}>
          Edit
        </button>
      </div>
      <div className="chapter-card-badges">
        <span className={`chapter-chip${row.enabled ? ' is-on' : ''}`}>{row.enabled ? 'Active' : 'Inactive'}</span>
        <span className="chapter-chip">{row.verified ? 'Contract verified' : 'Contract unverified'}</span>
        <span className="chapter-chip">{partnershipLabel(row.partnershipPermission)}</span>
      </div>
      <ul className="collection-meta">
        <li>
          <span>Chain</span>
          <strong>{row.chainId ?? '—'}</strong>
        </li>
        <li>
          <span>Contract</span>
          <strong className="wallet-chip">{shortAddress(row.contractAddress)}</strong>
        </li>
        <li>
          <span>Setup</span>
          <strong>{contractStatus(row)}</strong>
        </li>
        <li>
          <span>Chapters</span>
          <strong>
            {row.chapters.length === 0
              ? 'None linked'
              : row.chapters.map((ch) => `Ch ${String(ch.chapterNumber).padStart(2, '0')}`).join(', ')}
          </strong>
        </li>
      </ul>
      {row.chapters.length > 0 ? (
        <p className="admin-note">
          Linked:{' '}
          {row.chapters.map((ch) => (
            <Link key={ch.chapterNumber} to={`/chapter/${ch.chapterNumber}`}>
              Chapter {String(ch.chapterNumber).padStart(2, '0')}
            </Link>
          ))}
        </p>
      ) : null}
    </>
  );
}

function CollectionEditor({
  row,
  onClose,
  onSaved,
  onFailed,
}: {
  row: CollectionRow;
  onClose: () => void;
  onSaved: (message: string) => void | Promise<void>;
  onFailed: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    displayName: row.displayName,
    slug: row.slug,
    chainId: row.chainId?.toString() ?? '',
    contractAddress: row.contractAddress ?? '',
    tokenStandard: row.tokenStandard ?? '',
    communityGroup: row.communityGroup ?? '',
    artworkRef: row.artworkRef ?? '',
    displayColour: row.displayColour ?? '',
    displayOrder: String(row.displayOrder),
    privateNotes: row.privateNotes ?? '',
    verified: row.verified,
    partnershipPermission: row.partnershipPermission ?? 'unverified',
    enabled: row.enabled,
  });

  useEffect(() => {
    setForm({
      displayName: row.displayName,
      slug: row.slug,
      chainId: row.chainId?.toString() ?? '',
      contractAddress: row.contractAddress ?? '',
      tokenStandard: row.tokenStandard ?? '',
      communityGroup: row.communityGroup ?? '',
      artworkRef: row.artworkRef ?? '',
      displayColour: row.displayColour ?? '',
      displayOrder: String(row.displayOrder),
      privateNotes: row.privateNotes ?? '',
      verified: row.verified,
      partnershipPermission: row.partnershipPermission ?? 'unverified',
      enabled: row.enabled,
    });
  }, [row]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const chainId = form.chainId.trim() ? Number(form.chainId.trim()) : null;
      await founderApi(`/api/admin/founders/collections/${row.id}`, {
        method: 'POST',
        body: JSON.stringify({
          displayName: form.displayName,
          slug: form.slug,
          chainId,
          contractAddress: form.contractAddress.trim() || null,
          tokenStandard: form.tokenStandard || null,
          communityGroup: form.communityGroup.trim() || null,
          artworkRef: form.artworkRef.trim() || null,
          displayColour: form.displayColour.trim() || null,
          displayOrder: Number(form.displayOrder) || 0,
          privateNotes: form.privateNotes.trim() || null,
          verified: form.verified,
          partnershipPermission: form.partnershipPermission,
          enabled: form.enabled,
        }),
      });
      await onSaved('Collection saved.');
    } catch (reason: unknown) {
      onFailed(reason instanceof Error ? reason.message : 'Collection was not saved.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="admin-panel collection-editor" onSubmit={(event) => void save(event)}>
      <div className="admin-panel-head">
        <h2>Edit {row.displayName}</h2>
        <p>
          Saving a valid address does <strong>not</strong> verify the contract. Mark contract verified only after manual
          confirmation. Token-specific eligibility rules are not stored yet (no schema field).
        </p>
      </div>
      <div className="form-grid">
        <label>
          Display name
          <input value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} required />
        </label>
        <label>
          Slug
          <input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} required />
        </label>
        <label>
          Display order
          <input type="number" value={form.displayOrder} onChange={(e) => setForm({ ...form, displayOrder: e.target.value })} />
        </label>
        <label>
          Display colour
          <input value={form.displayColour} onChange={(e) => setForm({ ...form, displayColour: e.target.value })} placeholder="#RRGGBB or token name" />
        </label>
        <label>
          Artwork / logo ref
          <input value={form.artworkRef} onChange={(e) => setForm({ ...form, artworkRef: e.target.value })} placeholder="Path or asset key" />
        </label>
        <label>
          Community group
          <input value={form.communityGroup} onChange={(e) => setForm({ ...form, communityGroup: e.target.value })} placeholder="e.g. quirkies-family" />
        </label>
      </div>
      <label>
        Admin description &amp; notes
        <textarea rows={3} value={form.privateNotes} onChange={(e) => setForm({ ...form, privateNotes: e.target.value })} />
      </label>
      <section className="admin-panel admin-panel-nested">
        <CollectionSubhead title="On-chain configuration" />
        <label>
          Chain
          <select
            value={form.chainId}
            onChange={(e) => setForm({ ...form, chainId: e.target.value })}
          >
            <option value="">Not set</option>
            {CHAIN_PRESETS.map((chain) => (
              <option key={chain.id} value={String(chain.id)}>{chain.label}</option>
            ))}
            {form.chainId && !CHAIN_PRESETS.some((c) => String(c.id) === form.chainId) ? (
              <option value={form.chainId}>Custom ({form.chainId})</option>
            ) : null}
          </select>
        </label>
        <label>
          Custom chain ID (optional)
          <input value={form.chainId} onChange={(e) => setForm({ ...form, chainId: e.target.value })} inputMode="numeric" placeholder="Chain ID" />
        </label>
        <label>
          Contract address
          <input value={form.contractAddress} onChange={(e) => setForm({ ...form, contractAddress: e.target.value })} placeholder="0x…" autoComplete="off" />
        </label>
        <label>
          Token standard
          <select value={form.tokenStandard} onChange={(e) => setForm({ ...form, tokenStandard: e.target.value })}>
            <option value="">Not set</option>
            <option value="erc721">ERC-721</option>
            <option value="erc1155">ERC-1155</option>
          </select>
        </label>
      </section>
      <section className="admin-panel admin-panel-nested">
        <CollectionSubhead title="Status &amp; permissions" />
        <label className="admin-inline">
          <input type="checkbox" checked={form.verified} onChange={(e) => setForm({ ...form, verified: e.target.checked })} />
          Contract verified (manual — not inferred from address format)
        </label>
        <label>
          Official collaboration
          <select value={form.partnershipPermission} onChange={(e) => setForm({ ...form, partnershipPermission: e.target.value })}>
            {PARTNERSHIP_OPTIONS.map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select>
        </label>
        <label className="admin-inline">
          <input
            type="checkbox"
            checked={form.enabled}
            onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
          />
          Collection active (requires verified contract)
        </label>
        {row.chapters.length > 0 ? (
          <p className="admin-note">
            Used by chapters:{' '}
            {row.chapters.map((ch) => (
              <Link key={ch.chapterNumber} to={`/chapter/${ch.chapterNumber}`}>
                {String(ch.chapterNumber).padStart(2, '0')} {ch.title}
              </Link>
            ))}
          </p>
        ) : (
          <p className="admin-note">No chapters reference this collection yet.</p>
        )}
      </section>
      <div className="admin-actions">
        <button type="button" onClick={onClose}>Cancel</button>
        <button type="submit" className="is-yellow" disabled={busy}>{busy ? 'Saving…' : 'Save collection'}</button>
      </div>
    </form>
  );
}

function CollectionSubhead({ title }: { title: string }) {
  return (
    <div className="admin-panel-head">
      <h3>{title}</h3>
    </div>
  );
}