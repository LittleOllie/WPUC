import { useCallback, useRef, useState } from 'react';
import { dadArt, ollieArt } from './lib/assets.ts';
import {
  CommunityCarousel,
  type CommunityCarouselHandle,
} from './components/CommunityCarousel.tsx';
import { StorybookExperience } from './components/storybook/StorybookExperience.tsx';
import { captureBallFlights, type BallFlight } from './lib/ballFlights.ts';
import { PREVIEW_COLLECTIONS } from './data/collectionsPreview.ts';
import { Header } from './components/Header.tsx';
import { RainbowWord } from './components/RainbowWord.tsx';
import { WalletEntry } from './components/WalletEntry.tsx';
import { usePrefersReducedMotion } from './hooks/usePrefersReducedMotion.ts';

type Phase = 'landing' | 'storybook';

export function App() {
  const reducedMotion = usePrefersReducedMotion();
  const carouselRef = useRef<CommunityCarouselHandle>(null);
  const [phase, setPhase] = useState<Phase>('landing');
  const [walletRows, setWalletRows] = useState<string[]>(['']);
  const [validatedWallets, setValidatedWallets] = useState<string[]>([]);
  const [storybookActive, setStorybookActive] = useState(false);
  const [exploreLocked, setExploreLocked] = useState(false);
  const [ballFlights, setBallFlights] = useState<BallFlight[]>([]);

  const beginStorybook = useCallback((wallets: string[]) => {
    setValidatedWallets(wallets);
    setExploreLocked(true);
    carouselRef.current?.pause();

    const elements = carouselRef.current?.getBallElements() ?? [];
    setBallFlights(captureBallFlights(elements, PREVIEW_COLLECTIONS));
    setPhase('storybook');
    setStorybookActive(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const exitStorybook = useCallback(() => {
    setStorybookActive(false);
    setExploreLocked(false);
    setPhase('landing');
  }, []);

  const editWallets = useCallback(() => {
    setStorybookActive(false);
    setExploreLocked(false);
    setPhase('landing');
  }, []);

  const storyOverlay = phase === 'storybook';

  return (
    <div className={`ch-site${storyOverlay ? ' ch-site--storybook' : ''}`}>
      <Header />
      <main className="ch-main" id="top">
        <section className={`ch-hero${storyOverlay ? ' ch-hero--dim' : ''}`}>
          <p className="ch-hero__hand">Different worlds. One little adventure.</p>
          <h1 className="ch-hero__title">
            <span className="ch-hero__title-line">
              EVERY <RainbowWord text="STORY" /> HAS
            </span>
            <span className="ch-hero__title-line">
              A <RainbowWord text="BEGINNING" />.
            </span>
          </h1>
          <p className="ch-hero__lede">
            Discover your communities. Unlock your opportunity. Become part of the Little Ollie story.
          </p>
        </section>

        <section className="ch-stage" aria-label="Wallet entry">
          <div className={`ch-stage__layout${storyOverlay ? ' ch-stage__layout--transition' : ''}`}>
            <div className="ch-character ch-character--dad">
              <img src={dadArt} alt="" decoding="async" />
            </div>

            <div className="ch-stage__center">
              <CommunityCarousel
                ref={carouselRef}
                paused={storybookActive || exploreLocked}
                reducedMotion={reducedMotion}
                veil={storyOverlay}
              />
              <WalletEntry
                rows={walletRows}
                onRowsChange={setWalletRows}
                onExplore={beginStorybook}
                disabled={exploreLocked}
                pressing={storyOverlay}
              />
            </div>

            <div className="ch-character ch-character--ollie">
              <img src={ollieArt} alt="" decoding="async" />
            </div>
          </div>
        </section>

        <section className={`ch-program${storyOverlay ? ' ch-program--dim' : ''}`}>
          <p>
            11 Chapters · 1,111 Founder places
            <small>Programme structure figures — not live registration totals</small>
          </p>
        </section>

        <section className={`ch-steps${storyOverlay ? ' ch-steps--dim' : ''}`} id="how">
          <h2 className="ch-section__title">
            How It <RainbowWord text="Works" />
          </h2>
          <div className="ch-steps__grid">
            <article className="ch-step">
              <span>01</span>
              <strong>Enter your wallet</strong>
              Add the Ethereum wallets where you hold your NFTs.
            </article>
            <article className="ch-step">
              <span>02</span>
              <strong>Discover your communities</strong>
              Explore which eligible collections you hold when discovery is live.
            </article>
            <article className="ch-step">
              <span>03</span>
              <strong>Join the story</strong>
              When registration opens, eligible holders can apply for Little Ollie allocations.
            </article>
          </div>
        </section>

        <StorybookExperience
          active={storybookActive}
          flights={ballFlights}
          walletCount={validatedWallets.length}
          reducedMotion={reducedMotion}
          onEditWallets={editWallets}
          onStartAgain={exitStorybook}
        />

        <section id="community" className="ch-hidden-section" aria-hidden="true">
          {/* Future community participation statistics */}
        </section>
      </main>
    </div>
  );
}