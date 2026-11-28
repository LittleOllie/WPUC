import { useId, useState } from 'react';
import { MAX_WALLETS } from '../lib/config.ts';
import { normalizeWalletInput, validateWalletList } from '../lib/wallet.ts';
import { RainbowWord } from './RainbowWord.tsx';

type Props = {
  rows: string[];
  onRowsChange: (rows: string[]) => void;
  onExplore: (wallets: string[]) => void;
  disabled?: boolean;
  pressing?: boolean;
};

export function WalletEntry({ rows, onRowsChange, onExplore, disabled = false, pressing = false }: Props) {
  const baseId = useId();
  const [error, setError] = useState<string | null>(null);

  function updateRow(index: number, value: string) {
    onRowsChange(rows.map((row, i) => (i === index ? value : row)));
    setError(null);
  }

  function addRow() {
    if (rows.length >= MAX_WALLETS) return;
    onRowsChange([...rows, '']);
  }

  function removeRow(index: number) {
    if (rows.length <= 1) return;
    onRowsChange(rows.filter((_, i) => i !== index));
    setError(null);
  }

  function submit() {
    const normalized = rows.map(normalizeWalletInput).filter(Boolean);
    const result = validateWalletList(normalized);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    onExplore(result.wallets);
  }

  return (
    <section
      className={`ch-wallet-panel${pressing ? ' ch-wallet-panel--exit' : ''}`}
      aria-labelledby={`${baseId}-heading`}
    >
      <h2 id={`${baseId}-heading`}>
        Let&apos;s see what&apos;s in your <RainbowWord text="wallet" />.
      </h2>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (disabled) return;
          submit();
        }}
      >
        <div className="ch-wallet-list">
          {rows.map((row, index) => (
            <div key={`${baseId}-${index}`} className="ch-field-row">
              <div className="ch-field" style={{ flex: 1 }}>
                {rows.length > 1 ? <label htmlFor={`${baseId}-${index}`}>Wallet {index + 1}</label> : null}
                <input
                  id={`${baseId}-${index}`}
                  className="ch-input"
                  type="text"
                  inputMode="text"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Enter your Ethereum wallet address…"
                  value={row}
                  disabled={disabled}
                  aria-invalid={Boolean(error)}
                  onChange={(event) => updateRow(index, event.target.value)}
                />
              </div>
              {index > 0 ? (
                <button type="button" className="ch-remove" onClick={() => removeRow(index)} disabled={disabled}>
                  Remove
                </button>
              ) : null}
            </div>
          ))}
        </div>
        {error ? (
          <p className="ch-banner ch-banner--error" role="alert">
            {error}
          </p>
        ) : null}
        <p className="ch-hint">No wallet connection required to explore.</p>
        <div className="ch-actions">
          <button
            type="submit"
            className={`ch-btn-primary${pressing ? ' ch-btn-primary--pressed' : ''}`}
            disabled={disabled}
          >
            LET&apos;S EXPLORE!
          </button>
          {rows.length < MAX_WALLETS ? (
            <button type="button" className="ch-btn-ghost" onClick={addRow} disabled={disabled}>
              + Add another wallet
            </button>
          ) : null}
        </div>
      </form>
    </section>
  );
}