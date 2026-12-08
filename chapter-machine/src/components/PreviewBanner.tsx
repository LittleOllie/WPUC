import { previewFixturesEnabled } from '../machine/simulateScan.ts';

export function PreviewBanner() {
  if (!previewFixturesEnabled() && import.meta.env.PROD) {
    return (
      <div className="cm-preview-banner" role="status">
        Production preview shell — live ownership checks are not enabled.
      </div>
    );
  }

  return (
    <div className="cm-preview-banner" role="status">
      Phase 3A prototype — all scan results are <strong>simulated</strong>. Not a blockchain check.
    </div>
  );
}