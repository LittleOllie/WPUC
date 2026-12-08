import type { MachineState } from './machine/types.ts';
import { ChapterMachineVisual } from './components/ChapterMachineVisual.tsx';
import { CapsuleTray } from './components/CapsuleTray.tsx';
import { ChaptersIntro } from './components/ChaptersIntro.tsx';
import { CommunityExperiment } from './components/CommunityExperiment.tsx';
import { DevScenarioPanel } from './components/DevScenarioPanel.tsx';
import { PreviewBanner } from './components/PreviewBanner.tsx';
import { ResultsPanel } from './components/ResultsPanel.tsx';
import { SiteHeader } from './components/SiteHeader.tsx';
import { useChapterMachine } from './machine/useChapterMachine.ts';

function ConfettiHint({ phase }: { phase: MachineState }) {
  if (phase !== 'complete') return null;
  return (
    <p className="cm-hero__hand" aria-hidden>
      ✦ little celebration burst ✦
    </p>
  );
}

export function App() {
  const machine = useChapterMachine();
  const scanBusy = ['validating', 'scanning', 'dispensing'].includes(machine.phase);
  const focusMachine = scanBusy || machine.phase === 'revealing' || machine.phase === 'complete';

  return (
    <div className="cm-site">
      <PreviewBanner />
      <SiteHeader />
      <DevScenarioPanel
        scenario={machine.devScenario}
        onScenario={machine.setDevScenario}
        skipAnimations={machine.skipAnimations}
        onToggleSkip={machine.toggleSkipAnimations}
      />

      <section
        id="machine"
        className={`cm-hero${focusMachine ? ' cm-hero--focus-machine' : ''}`}
        aria-labelledby="cm-hero-title"
      >
        <div className="cm-hero__copy">
          <p className="cm-hero__hand">Dad &amp; Ollie&apos;s community detector</p>
          <h1 id="cm-hero-title">Pull the lever. Discover your Chapters.</h1>
          <p className="cm-hero__lede">
            A ridiculous arcade capsule machine that finds which approved NFT communities might welcome you into Little
            Ollie Chapters — a playful scan, not a cold whitelist form.
          </p>
          <ConfettiHint phase={machine.phase} />
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void machine.pullLever();
            }}
          >
            <div className="cm-wallet-field">
              <label htmlFor="wallet">Ethereum wallet</label>
              <input
                id="wallet"
                name="wallet"
                type="text"
                inputMode="text"
                autoComplete="off"
                spellCheck={false}
                placeholder="0x…"
                value={machine.wallet}
                disabled={scanBusy}
                onChange={(event) => machine.setWallet(event.target.value)}
                aria-invalid={Boolean(machine.validationMessage)}
                aria-describedby={machine.validationMessage ? 'wallet-error' : 'wallet-hint'}
              />
              {machine.validationMessage ? (
                <p id="wallet-error" className="cm-wallet-hint cm-wallet-hint--error" role="alert">
                  {machine.validationMessage}
                </p>
              ) : (
                <p id="wallet-hint" className="cm-wallet-hint">
                  Preview scans use simulated fixtures. No payment. No random prizes.
                </p>
              )}
            </div>
            <button type="submit" className="cm-lever-btn" disabled={scanBusy || !machine.wallet.trim()}>
              {scanBusy ? 'Machine running…' : 'PULL THE LEVER!'}
            </button>
          </form>
        </div>

        <ChapterMachineVisual
          phase={machine.phase}
          bubbleColors={machine.capsules.map((row) => row.collection.displayColour)}
        />
      </section>

      <CapsuleTray
        phase={machine.phase}
        capsules={machine.capsules}
        dispensedCount={machine.dispensedCount}
        onOpen={machine.openCapsule}
        onRevealAll={machine.revealAll}
      />

      <ResultsPanel
        phase={machine.phase}
        capsules={machine.capsules}
        communitiesFound={machine.communitiesFound}
        potentialAllocations={machine.potentialAllocations}
        errorMessage={machine.errorMessage}
        onRetry={machine.tryAgain}
      />

      <section className="cm-section cm-how-modal" id="how">
        <h2>How It Works</h2>
        <p>Enter a wallet, pull the lever, open each capsule, and see how many potential Chapter allocations might fit.</p>
        <details>
          <summary>The honest version</summary>
          <ol>
            <li>We check approved ERC-721 collections only (future phase).</li>
            <li>Up to one potential allocation per qualifying community, max three per wallet (proposal).</li>
            <li>Verify wallet control before any real claim (future).</li>
            <li>This build uses labelled simulation — not chain data.</li>
          </ol>
        </details>
      </section>

      <CommunityExperiment />
      <ChaptersIntro />
    </div>
  );
}