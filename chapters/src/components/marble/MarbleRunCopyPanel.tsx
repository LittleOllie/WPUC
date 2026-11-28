import type { MarbleScenarioId } from '../../lib/marbleEligibility.ts';
import { MARBLE_SCENARIO_OPTIONS } from '../../lib/marbleEligibility.ts';
import { RainbowWord } from '../RainbowWord.tsx';

type Phase = 'activate' | 'assemble' | 'ready' | 'racing' | 'results';

type Props = {
  phase: Phase;
  preview: boolean;
  scenario: MarbleScenarioId;
  onScenarioChange: (id: MarbleScenarioId) => void;
  onRoll: () => void;
  showCta: boolean;
};

export function MarbleRunCopyPanel({
  phase,
  preview,
  scenario,
  onScenarioChange,
  onRoll,
  showCta,
}: Props) {
  const stageLabel =
    phase === 'activate' || phase === 'assemble'
      ? 'Building the machine…'
      : phase === 'racing'
        ? 'Scanning your communities…'
        : 'Ready to roll';

  return (
    <header className="ch-marble-hero">
      <p className="ch-marble-hero__eyebrow">Little Ollie Chapters</p>
      <h2 className="ch-marble-hero__title">The Little Ollie Marble Run</h2>
      <p className="ch-marble-hero__tagline">Let&apos;s see which communities are in your wallet.</p>
      <p className="ch-marble-hero__body">
        Enter your wallet, roll the marbles, and discover which communities unlock your Chapter journey.
      </p>

      <p className="ch-marble-hero__stage" aria-live="polite">
        <span className="ch-marble-hero__stage-dot" aria-hidden="true" />
        {stageLabel}
      </p>

      <div className="ch-marble-hero__characters" aria-hidden="true">
        <p className="ch-marble-hero__bubble ch-marble-hero__bubble--dad">We built this one together.</p>
        <p className="ch-marble-hero__bubble ch-marble-hero__bubble--ollie">Ready when you are!</p>
      </div>

      {preview ? (
        <label className="ch-marble-hero__fixture">
          <span>Development fixture</span>
          <select
            value={scenario}
            onChange={(event) => onScenarioChange(event.target.value as MarbleScenarioId)}
          >
            {MARBLE_SCENARIO_OPTIONS.map((row) => (
              <option key={row.id} value={row.id}>
                {row.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {showCta ? (
        <button type="button" className="ch-btn-primary ch-marble-hero__roll" onClick={onRoll}>
          LET&apos;S ROLL!
        </button>
      ) : null}

      {phase === 'racing' ? (
        <p className="ch-marble-hero__rolling">
          Watching community marbles on the track…
        </p>
      ) : null}

      <p className="ch-marble-hero__sticker">
        <span className="ch-marble-hero__spark" aria-hidden="true">
          ★
        </span>
        Dad + Ollie workshop <RainbowWord text="Mk1" />
      </p>
    </header>
  );
}