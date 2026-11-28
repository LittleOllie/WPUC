import type { CSSProperties } from 'react';
import { storybookAssetUrl, STORYBOOK_ASSET_MANIFEST } from '../../lib/storybookAssets.ts';
import type { StorybookState } from './storybookState.ts';
import { showClosedBook, showOpenBook } from './storybookState.ts';

type Props = {
  state: StorybookState;
  opening: boolean;
};

export function StorybookBook({ state, opening }: Props) {
  const closedVisible = showClosedBook(state, showOpenBook(state));
  const openVisible = showOpenBook(state);
  const openingActive = state === 'BOOK_OPENING' || opening;

  const closedRatio = STORYBOOK_ASSET_MANIFEST.bookClosed.width / STORYBOOK_ASSET_MANIFEST.bookClosed.height;
  const openRatio = STORYBOOK_ASSET_MANIFEST.bookOpen.width / STORYBOOK_ASSET_MANIFEST.bookOpen.height;

  return (
    <div
      className="ch-storybook-book"
      style={{ '--ch-book-closed-ar': closedRatio, '--ch-book-open-ar': openRatio } as CSSProperties}
    >
      <p className="ch-storybook-book__shadow" aria-hidden="true" />

      {closedVisible ? (
        <img
          className={[
            'ch-storybook-book__img',
            'ch-storybook-book__img--closed',
            state === 'BOOK_APPEARING' ? 'ch-storybook-book__img--enter' : '',
            openingActive ? 'ch-storybook-book__img--closing' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          src={storybookAssetUrl('bookClosed')}
          width={STORYBOOK_ASSET_MANIFEST.bookClosed.width}
          height={STORYBOOK_ASSET_MANIFEST.bookClosed.height}
          alt=""
          draggable={false}
          decoding="sync"
        />
      ) : null}

      {openingActive ? (
        <img
          className="ch-storybook-book__img ch-storybook-book__img--burst"
          src={storybookAssetUrl('magicBurst')}
          alt=""
          draggable={false}
          decoding="sync"
          aria-hidden="true"
        />
      ) : null}

      {openVisible || openingActive ? (
        <img
          className={[
            'ch-storybook-book__img',
            'ch-storybook-book__img--open',
            openVisible ? 'ch-storybook-book__img--open-visible' : '',
            openingActive ? 'ch-storybook-book__img--opening' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          src={storybookAssetUrl('bookOpen')}
          width={STORYBOOK_ASSET_MANIFEST.bookOpen.width}
          height={STORYBOOK_ASSET_MANIFEST.bookOpen.height}
          alt=""
          draggable={false}
          decoding="sync"
        />
      ) : null}
    </div>
  );
}