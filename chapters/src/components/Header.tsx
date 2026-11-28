import { labsLogo } from '../lib/assets.ts';
import { LABS_ORIGIN } from '../lib/config.ts';

export function Header() {
  return (
    <header className="ch-header">
      <div className="ch-header__inner">
        <a className="ch-header__brand" href="#top">
          <img src={labsLogo} alt="" width={40} height={40} decoding="async" />
          <span className="ch-header__brand-text--long">Little Ollie Chapters</span>
          <span className="ch-header__brand-text--short">Chapters</span>
        </a>
        <nav className="ch-header__nav" aria-label="Primary">
          <a href="#how">How It Works</a>
          <a href="#community">Community</a>
          <a className="ch-back" href={LABS_ORIGIN}>
            Back to Labs
          </a>
        </nav>
      </div>
    </header>
  );
}