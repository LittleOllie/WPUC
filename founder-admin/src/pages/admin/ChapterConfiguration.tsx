import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AdminCard,
  Button,
  FormField,
  SectionHeader,
  SelectInput,
  StatusBadge,
  TextArea,
  TextInput,
} from '../../components/admin/primitives.tsx';
import { collectionInitials } from '../../founder/collectionTypes.ts';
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

interface EligibleCollection {
  id: string;
  displayName: string;
  chainId: number | null;
  enabled: boolean;
  verified: boolean;
  displayColour: string | null;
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
  eligibleCollections,
  onChange,
}: {
  chapterNumber: number;
  title: string;
  config: ChapterConfig | null;
  eligibleCollections: EligibleCollection[];
  onChange: () => void;
}) {
  const [form, setForm] = useState({
    title,
    shortDescription: config?.shortDescription ?? '',
    longDescription: config?.longDescription ?? '',
    entryMethod: config?.entryMethod ?? 'manual',
    publicVisibility: config?.publicVisibility ?? 'hidden',
    applicationStatus: config?.applicationStatus ?? 'closed',
    applicationOpensAt: config?.applicationOpensAt?.slice(0, 16) ?? '',
    applicationClosesAt: config?.applicationClosesAt?.slice(0, 16) ?? '',
  });
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setForm({
      title,
      shortDescription: config?.shortDescription ?? '',
      longDescription: config?.longDescription ?? '',
      entryMethod: config?.entryMethod ?? 'manual',
      publicVisibility: config?.publicVisibility ?? 'hidden',
      applicationStatus: config?.applicationStatus ?? 'closed',
      applicationOpensAt: config?.applicationOpensAt?.slice(0, 16) ?? '',
      applicationClosesAt: config?.applicationClosesAt?.slice(0, 16) ?? '',
    });
  }, [title, config]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setNotice(null);
    setBusy(true);
    try {
      await founderApi(`/api/admin/founders/chapters/${chapterNumber}/config`, {
        method: 'POST',
        body: JSON.stringify({
          title: form.title,
          shortDescription: form.shortDescription || null,
          longDescription: form.longDescription || null,
          entryMethod: form.entryMethod,
          publicVisibility: form.publicVisibility,
          applicationStatus: form.applicationStatus,
          applicationOpensAt: form.applicationOpensAt ? new Date(form.applicationOpensAt).toISOString() : null,
          applicationClosesAt: form.applicationClosesAt ? new Date(form.applicationClosesAt).toISOString() : null,
        }),
      });
      setNotice('Chapter configuration saved.');
      onChange();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Chapter settings were not saved.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="admin-stack" onSubmit={(event) => void save(event)}>
      {notice ? <p className={`ui-banner${notice.includes('not') ? ' ui-banner--error' : ' ui-banner--ok'}`} role="alert">{notice}</p> : null}
      <AdminCard>
        <SectionHeader title="Chapter identity" description="Editable text for Admin and future public pages. Does not change Founder numbering." />
        <FormField label="Chapter name" htmlFor="ch-title">
          <TextInput id="ch-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
        </FormField>
        <FormField label="Short description" htmlFor="ch-short">
          <TextArea id="ch-short" value={form.shortDescription} onChange={(e) => setForm({ ...form, shortDescription: e.target.value })} rows={2} />
        </FormField>
        <FormField label="Public description" htmlFor="ch-long">
          <TextArea id="ch-long" value={form.longDescription} onChange={(e) => setForm({ ...form, longDescription: e.target.value })} rows={4} />
        </FormField>
      </AdminCard>
      <AdminCard>
        <SectionHeader title="Entry & applications" description="Public intake is not live in this phase." />
        <FormField label="Entry method" htmlFor="ch-entry">
          <SelectInput id="ch-entry" value={form.entryMethod} onChange={(e) => setForm({ ...form, entryMethod: e.target.value })}>
            {ENTRY_OPTIONS.map(([id, text]) => (
              <option key={id} value={id}>{text}</option>
            ))}
          </SelectInput>
        </FormField>
        <div className="ui-form-grid">
          <FormField label="Public visibility" htmlFor="ch-vis">
            <SelectInput id="ch-vis" value={form.publicVisibility} onChange={(e) => setForm({ ...form, publicVisibility: e.target.value })}>
              <option value="hidden">Hidden</option>
              <option value="listed">Listed (future)</option>
              <option value="featured">Featured (future)</option>
            </SelectInput>
          </FormField>
          <FormField label="Application status" htmlFor="ch-app">
            <SelectInput id="ch-app" value={form.applicationStatus} onChange={(e) => setForm({ ...form, applicationStatus: e.target.value })}>
              <option value="draft">Draft</option>
              <option value="scheduled">Scheduled</option>
              <option value="closed">Closed</option>
            </SelectInput>
          </FormField>
        </div>
        <div className="ui-form-grid">
          <FormField label="Opens" htmlFor="ch-open">
            <TextInput id="ch-open" type="datetime-local" value={form.applicationOpensAt} onChange={(e) => setForm({ ...form, applicationOpensAt: e.target.value })} />
          </FormField>
          <FormField label="Closes" htmlFor="ch-close">
            <TextInput id="ch-close" type="datetime-local" value={form.applicationClosesAt} onChange={(e) => setForm({ ...form, applicationClosesAt: e.target.value })} />
          </FormField>
        </div>
        <p className="ui-field__hint">Public applications and wallet checks remain disabled until a later phase.</p>
      </AdminCard>
      {form.entryMethod === 'nft_community' ? (
        <AdminCard>
          <SectionHeader
            title="Eligible collections"
            description="Assigned in eligibleCollections.config.ts. Shown here for reference only."
          />
          {eligibleCollections.length === 0 ? (
            <p className="ui-field__hint">No collections are assigned to this chapter in the project config.</p>
          ) : (
            <div className="chapter-config-collections">
              {eligibleCollections.map((row) => (
                <div key={row.id} className="collection-pick is-static">
                  <span className="catalogue-thumb" style={{ background: row.displayColour || '#f0ebe3' }} aria-hidden="true">
                    <span>{collectionInitials(row.displayName)}</span>
                  </span>
                  <span>
                    <strong>{row.displayName}</strong>
                    <br />
                    <small>{row.chainId ? `Chain ${row.chainId}` : 'No chain'} · {row.verified && row.enabled ? 'Ready' : 'Inactive / draft'}</small>
                  </span>
                  <StatusBadge tone={row.enabled && row.verified ? 'success' : 'muted'}>{row.enabled ? 'Active' : 'Inactive'}</StatusBadge>
                </div>
              ))}
            </div>
          )}
          <p className="ui-field__hint"><Link to="/collections">View catalogue</Link></p>
        </AdminCard>
      ) : null}
      <div className="ui-actions">
        <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Saving…' : 'Save configuration'}</Button>
      </div>
    </form>
  );
}