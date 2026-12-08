import { labsLogo } from '../assets.ts';

export function SiteHeader() {
  return (
    <header className="cm-header">
      <a className="cm-header__brand" href="#machine" aria-label="Little Ollie Chapters home">
        <img src={labsLogo} alt="" width={48} height={48} decoding="async" />
        <div className="cm-header__title">
          Little Ollie
          <span>The Chapter Machine</span>
        </div>
      </a>
      <nav className="cm-nav" aria-label="Primary">
        <a href="#machine">The Chapter Machine</a>
        <a href="#how">How It Works</a>
        <a href="#chapters">Chapters</a>
        <a href="#community">Community</a>
      </nav>
    </header>
  );
}