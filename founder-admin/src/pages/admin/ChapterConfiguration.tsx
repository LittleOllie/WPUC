import { useEffect, useState, type FormEvent } from 'react';
import { founderApi } from '../../founder/api.ts';

interface ChapterConfig {
  title?: string;
  shortDescription: string | null;
  longDescription: string | null;
  entryMethod: string;
  entryMethodLabel: string;
  publicVisibility: string;
  applicationStatus: string;
  applicationStatusLabel: string;
  applicationOpensAt: string | null;
  applicationClosesAt: string | null;
  publicApplicationsEnabled: boolean;
}

interface CollectionRow {
  id: string;
  displayName: string;
  eligibilityReady: boolean;
  enabled: boolean;
  verified: boolean;
}

const ENTRY_OPTIONS = [
  ['manual', 'Manual selection'],
  ['nomination', 'Community nominations'],
  ['nft_community', 'NFT community access'],
  ['open_application', 'Open application'],
  ['invitation', 'Private invitation'],
  ['creative', 'Creative contribution'],
] as const;

export function ChapterConfiguration({
  chapterNumber,
  title,
  config,
  collectionIds,
  onChange,
}: {
  chapterNumber: number;
  title: string;
  config: ChapterConfig | null;
  collectionIds: string[];
  onChange: () => void;
}) {
  const [catalogue, setCatalogue] = useState<CollectionRow[]>([]);
  const [form, setForm] = useState({
    title,
    shortDescription: config?.shortDescription ?? '',
    longDescription: config?.longDescription ?? '',
    entryMethod: config?.entryMethod ?? 'manual',
    publicVisibility: config?.publicVisibility ?? 'hidden',
    applicationStatus: config?.applicationStatus ?? 'closed',
    applicationOpensAt: config?.applicationOpensAt?.slice(0, 16) ?? '',
    applicationClosesAt: config?.applicationClosesAt?.slice(0, 16) ?? '',
    selected: new Set(collectionIds),
  });
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      title,
      shortDescription: config?.shortDescription ?? '',
      longDescription: config?.longDescription ?? '',
      entryMethod: config?.entryMethod ?? 'manual',
      publicVisibility: config?.publicVisibility ?? 'hidden',
      applicationStatus: config?.applicationStatus ?? 'closed',
      applicationOpensAt: config?.applicationOpensAt?.slice(0, 16) ?? '',
      applicationClosesAt: config?.applicationClosesAt?.slice(0, 16) ?? '',
      selected: new Set(collectionIds),
    }));
  }, [title, config, collectionIds]);

  useEffect(() => {
    void founderApi<{ collections: CollectionRow[] }>('/api/admin/founders/collections')
      .then((body) => setCatalogue(body.collections))
      .catch(() => undefined);
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    setNotice(null);
    const payload = {
      title: form.title,
      shortDescription: form.shortDescription || null,
      longDescription: form.longDescription || null,
      entryMethod: form.entryMethod,
      publicVisibility: form.publicVisibility,
      applicationStatus: form.applicationStatus,
      applicationOpensAt: form.applicationOpensAt ? new Date(form.applicationOpensAt).toISOString() : null,
      applicationClosesAt: form.applicationClosesAt ? new Date(form.applicationClosesAt).toISOString() : null,
    };
    try {
      await founderApi(`/api/admin/founders/chapters/${chapterNumber}/config`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Chapter settings were not saved.');
      return;
    }
    try {
      await founderApi(`/api/admin/founders/chapters/${chapterNumber}/collections`, {
        method: 'POST',
        body: JSON.stringify({ collectionIds: [...form.selected] }),
      });
      setNotice('Chapter configuration saved.');
      onChange();
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Collection assignment failed.';
      setNotice(`Chapter settings saved, but eligible collections were not updated: ${detail}`);
      onChange();
    }
  }

  return (
    <form className="admin-stack" onSubmit={(event) => void save(event)}>
      {notice ? <p className="admin-alert" role="alert">{notice}</p> : null}
      <section className="admin-panel">
        <div className="admin-panel-head">
          <h2>Chapter details</h2>
          <p>Editable text for Admin and future public pages. Does not change Founder numbering.</p>
        </div>
        <label>Chapter name<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></label>
        <label>Short description<textarea value={form.shortDescription} onChange={(e) => setForm({ ...form, shortDescription: e.target.value })} rows={2} /></label>
        <label>Public description<textarea className="bulk-paste" value={form.longDescription} onChange={(e) => setForm({ ...form, longDescription: e.target.value })} rows={4} /></label>
      </section>
      <section className="admin-panel">
        <div className="admin-panel-head">
          <h2>Entry &amp; applications</h2>
          <p>Application status prepares the Chapter. Public intake is <strong>not</strong> live in this phase.</p>
        </div>
        <MotionPair label="Entry method" value={form.entryMethod} options={ENTRY_OPTIONS} onChange={(entryMethod: string) => setForm({ ...form, entryMethod })} />
        <label>
          Public visibility
          <select value={form.publicVisibility} onChange={(e) => setForm({ ...form, publicVisibility: e.target.value })}>
            <option value="hidden">Hidden</option>
            <option value="listed">Listed (future)</option>
            <option value="featured">Featured (future)</option>
          </select>
        </label>
        <label>
          Application status
          <select value={form.applicationStatus} onChange={(e) => setForm({ ...form, applicationStatus: e.target.value })}>
            <option value="draft">Draft</option>
            <option value="scheduled">Scheduled</option>
            <option value="closed">Closed</option>
          </select>
        </label>
        <div className="form-grid">
          <label>Opens<input type="datetime-local" value={form.applicationOpensAt} onChange={(e) => setForm({ ...form, applicationOpensAt: e.target.value })} /></label>
          <label>Closes<input type="datetime-local" value={form.applicationClosesAt} onChange={(e) => setForm({ ...form, applicationClosesAt: e.target.value })} /></label>
        </div>
        {config && !config.publicApplicationsEnabled ? (
          <p className="admin-note">Public applications and wallet checks remain disabled until a later phase.</p>
        ) : null}
      </section>
      {form.entryMethod === 'nft_community' ? (
        <section className="admin-panel">
          <div className="admin-panel-head">
            <h2>Eligible collections</h2>
            <p>Draft catalogue only. Inactive collections cannot be used for public eligibility.</p>
          </div>
          <div className="admin-stack">
            {catalogue.map((row) => (
              <label key={row.id} className="admin-inline">
                <input
                  type="checkbox"
                  checked={form.selected.has(row.id)}
                  onChange={(event) => {
                    const next = new Set(form.selected);
                    if (event.target.checked) next.add(row.id);
                    else next.delete(row.id);
                    setForm({ ...form, selected: next });
                  }}
                />
                {row.displayName}
                {!row.enabled || !row.verified ? ' (draft)' : ''}
              </label>
            ))}
          </div>
        </section>
      ) : null}
      <div className="admin-actions">
        <button type="submit" className="is-yellow">Save configuration</button>
      </div>
    </form>
  );
}

function MotionPair({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: ReadonlyArray<readonly [string, string]>;
  onChange: (value: string) => void;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map(([id, text]) => (
          <option key={id} value={id}>{text}</option>
        ))}
      </select>
    </label>
  );
}