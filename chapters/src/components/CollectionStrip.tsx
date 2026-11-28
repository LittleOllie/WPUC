import { PREVIEW_COLLECTIONS } from '../data/collectionsPreview.ts';
import { publicAssetUrl } from '../lib/assets.ts';
import { publicCollectionLogosEnabled } from '../lib/config.ts';

export function CollectionStrip() {
  if (!publicCollectionLogosEnabled()) return null;

  return (
    <section className="ch-collections" aria-label="Eligible communities preview">
      <p className="ch-collections__note">Preview — configured communities (not live eligibility yet)</p>
      <div className="ch-collection-strip">
        {PREVIEW_COLLECTIONS.map((row) => (
          <div key={row.slug} className="ch-collection-item">
            <img src={publicAssetUrl(row.artworkRef)} alt="" width={68} height={68} loading="lazy" decoding="async" />
            <span>{row.displayName}</span>
          </div>
        ))}
      </div>
    </section>
  );
}