import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminLayout } from '../../components/admin/AdminLayout.tsx';
import { AdminPageHeader, Button, StatCard, TextInput } from '../../components/admin/primitives.tsx';
import { collectionArtUrl } from '../../founder/collectionArt.ts';
import {
  type CollectionRow,
  collectionInitials,
  contractStatus,
  partnershipLabel,
  shortAddress,
} from '../../founder/collectionTypes.ts';
import { founderApi } from '../../founder/api.ts';

type Filter = 'all' | 'active' | 'inactive' | 'needs-setup';

export function CollectionsPage() {
  const [rows, setRows] = useState<CollectionRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    void founderApi<{ collections: CollectionRow[] }>('/api/admin/founders/collections')
      .then((body) => setRows(body.collections))
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Collections could not be loaded.'));
  }, []);

  const stats = useMemo(() => {
    const active = rows.filter((r) => r.enabled).length;
    const needsSetup = rows.filter((r) => contractStatus(r) !== 'configured' || !r.verified).length;
    return { total: rows.length, active, needsSetup };
  }, [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (q && !row.displayName.toLowerCase().includes(q) && !row.slug.toLowerCase().includes(q)) return false;
      if (filter === 'active') return row.enabled;
      if (filter === 'inactive') return !row.enabled;
      if (filter === 'needs-setup') return contractStatus(row) !== 'configured' || !row.verified;
      return true;
    });
  }, [rows, query, filter]);

  async function copyAddress(address: string) {
    await navigator.clipboard.writeText(address);
    setCopied(address);
    window.setTimeout(() => setCopied(null), 2000);
  }

  return (
    <AdminLayout>
      <AdminPageHeader
        title="Collections"
        description="Approved NFT communities for Chapter eligibility (read-only catalogue)."
      />

      <p className="ui-field__hint config-note">
        Eligible collections are managed through the Little Ollie project configuration (
        <code>holder-app/server/src/config/eligibleCollections.config.ts</code>
        ). After editing, run <code>npm run collections:sync</code> and restart the Founder API.
      </p>

      {error ? <p className="ui-banner ui-banner--error" role="alert">{error}</p> : null}
      {copied ? <p className="ui-banner ui-banner--ok" role="status">Contract address copied.</p> : null}

      <div className="ui-stat-row">
        <StatCard label="Total collections" value={stats.total} />
        <StatCard label="Active" value={stats.active} tone="green" />
        <StatCard label="Needs setup" value={stats.needsSetup} tone="warn" />
      </div>

      <CatalogueToolbar query={query} setQuery={setQuery} filter={filter} setFilter={setFilter} />

      <CatalogueGrid rows={filtered} onCopy={copyAddress} />
    </AdminLayout>
  );
}

function CatalogueToolbar({
  query,
  setQuery,
  filter,
  setFilter,
}: {
  query: string;
  setQuery: (v: string) => void;
  filter: Filter;
  setFilter: (v: Filter) => void;
}) {
  const filters: Array<{ id: Filter; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'active', label: 'Active' },
    { id: 'inactive', label: 'Inactive' },
    { id: 'needs-setup', label: 'Needs setup' },
  ];
  return (
    <hgroup className="catalogue-toolbar">
      <TextInput type="search" className="catalogue-search" placeholder="Search collections" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search collections" />
      <div className="catalogue-filters" role="tablist" aria-label="Filter collections">
        {filters.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={filter === item.id}
            className={`ui-filter${filter === item.id ? ' is-active' : ''}`}
            onClick={() => setFilter(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
    </hgroup>
  );
}

function CatalogueGrid({ rows, onCopy }: { rows: CollectionRow[]; onCopy: (address: string) => void }) {
  if (rows.length === 0) {
    return <p className="ui-empty-inline">No collections match this filter.</p>;
  }
  return (
    <div className="catalogue-grid">
      {rows.map((row) => (
        <article key={row.id} className="catalogue-card catalogue-card--static">
          <CollectionThumb row={row} />
          <div className="catalogue-card__body">
            <h2 className="catalogue-card__name">{row.displayName}</h2>
            <p className="catalogue-card__sub">/{row.slug}</p>
            <dl className="catalogue-card__facts">
              <Fact label="Chain" value={row.chainId != null ? `Ethereum (${row.chainId})` : 'Not configured'} />
              <Fact label="Standard" value={row.tokenStandard ? row.tokenStandard.toUpperCase() : 'Not set'} />
              <Fact label="Contract" value={row.contractAddress ? (shortAddress(row.contractAddress) ?? '—') : 'Not configured'} />
              <Fact label="Verified" value={row.verified ? 'Yes' : 'No'} />
              <Fact label="Status" value={row.enabled ? 'Active' : 'Inactive'} />
              <Fact label="Collaboration" value={partnershipLabel(row.partnershipPermission)} />
            </dl>
            <div className="catalogue-card__actions">
              {row.contractAddress ? (
                <Button type="button" variant="ghost" onClick={() => void onCopy(row.contractAddress!)}>Copy contract</Button>
              ) : null}
              {row.collectionPageUrl ? (
                <a className="ui-link-button" href={row.collectionPageUrl} target="_blank" rel="noopener noreferrer">
                  Collection page
                </a>
              ) : null}
            </div>
            {row.chapters.length > 0 ? (
              <p className="catalogue-card__chapters">
                Chapters:{' '}
                {row.chapters.map((c) => (
                  <Link key={c.chapterNumber} to={`/chapter/${c.chapterNumber}`}>
                    {String(c.chapterNumber).padStart(2, '0')}
                  </Link>
                ))}
              </p>
            ) : (
              <p className="catalogue-card__chapters">Not assigned to any chapters</p>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}

function CollectionThumb({ row }: { row: CollectionRow }) {
  const art = collectionArtUrl(row.artworkRef);
  return (
    <div className="catalogue-thumb" style={{ background: row.displayColour || '#f0ebe3' }}>
      {art ? (
        <img src={art} alt="" width={120} height={120} loading="lazy" decoding="async" className="catalogue-thumb__img" />
      ) : (
        <span aria-hidden="true">{collectionInitials(row.displayName)}</span>
      )}
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}