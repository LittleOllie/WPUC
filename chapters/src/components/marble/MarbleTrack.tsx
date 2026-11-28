type Props = {
  assembled: boolean;
  gateOpen?: boolean;
  className?: string;
};

export function MarbleTrack({ assembled, gateOpen = false, className = '' }: Props) {
  return (
    <svg
      className={`ch-marble-track${assembled ? ' ch-marble-track--assembled' : ''}${
        gateOpen ? ' ch-marble-track--gate-open' : ''
      }${className ? ` ${className}` : ''}`}
      viewBox="0 0 480 680"
      role="img"
      aria-label="Little Ollie marble machine"
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <linearGradient id="ch-cabinet" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fffefb" />
          <stop offset="55%" stopColor="#fff6e8" />
          <stop offset="100%" stopColor="#f9ecd9" />
        </linearGradient>
        <linearGradient id="ch-wood-a" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f0d4a6" />
          <stop offset="45%" stopColor="#e2b877" />
          <stop offset="100%" stopColor="#c9944e" />
        </linearGradient>
        <linearGradient id="ch-wood-b" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#eec995" />
          <stop offset="100%" stopColor="#b98645" />
        </linearGradient>
        <linearGradient id="ch-tube" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#8ee8ff" />
          <stop offset="100%" stopColor="#4ec4ef" />
        </linearGradient>
        <linearGradient id="ch-tray-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffe566" />
          <stop offset="50%" stopColor="#ffd84d" />
          <stop offset="100%" stopColor="#ffb520" />
        </linearGradient>
        <filter id="ch-soft-shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="4" stdDeviation="5" floodColor="#111" floodOpacity="0.14" />
        </filter>
        <filter id="ch-glow-gold" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Cabinet shell */}
      <g className="ch-marble-track__cabinet ch-marble-track__piece ch-marble-track__piece--cabinet" filter="url(#ch-soft-shadow)">
        <rect x="12" y="12" width="456" height="656" rx="36" fill="#111" />
        <rect x="18" y="18" width="444" height="644" rx="32" fill="url(#ch-cabinet)" stroke="#111" strokeWidth="3" />
        <rect x="32" y="32" width="416" height="616" rx="24" fill="#fffdf7" stroke="rgba(17,17,17,0.15)" strokeWidth="1.5" />
      </g>

      {/* Workshop stickers */}
      <g className="ch-marble-track__deco ch-marble-track__piece ch-marble-track__piece--deco1">
        <rect x="352" y="48" width="78" height="26" rx="8" fill="#ffd84d" stroke="#111" strokeWidth="1.8" transform="rotate(4 391 61)" />
        <text x="391" y="65" textAnchor="middle" fontSize="9" fontFamily="Fredoka, sans-serif" fontWeight="700" transform="rotate(4 391 61)">
          v1.0
        </text>
      </g>
      <text className="ch-marble-track__deco ch-marble-track__piece ch-marble-track__piece--deco2" x="56" y="58" fontSize="11" fontFamily="Caveat, cursive" fill="#e878a8">
        Dad + Ollie build notes
      </text>

      {/* Ramps */}
      <g className="ch-marble-track__piece ch-marble-track__piece--1">
        <path d="M 52 108 L 208 118 L 232 178 L 92 162 Z" fill="url(#ch-wood-a)" stroke="#111" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M 52 108 L 208 118 L 232 178" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="2" />
      </g>
      <g className="ch-marble-track__piece ch-marble-track__piece--2">
        <path d="M 268 158 L 404 178 L 364 236 L 228 214 Z" fill="url(#ch-wood-b)" stroke="#111" strokeWidth="2.5" />
        <path d="M 268 158 L 404 178 L 364 236" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="2" />
      </g>
      <g className="ch-marble-track__piece ch-marble-track__piece--3">
        <path d="M 76 248 L 220 262 L 196 322 L 48 300 Z" fill="url(#ch-wood-a)" stroke="#111" strokeWidth="2.5" />
      </g>

      {/* Spinner wheel */}
      <g className="ch-marble-track__piece ch-marble-track__piece--4">
        <circle cx="348" cy="268" r="44" fill="#f4a8c8" stroke="#111" strokeWidth="2.5" />
        <circle cx="348" cy="268" r="28" fill="#fff9ef" stroke="#111" strokeWidth="2" />
        <circle cx="348" cy="268" r="8" fill="#111" />
        <path d="M 348 224 L 348 248 M 348 288 L 348 312 M 304 268 L 328 268 M 368 268 L 392 268" stroke="#111" strokeWidth="2.5" strokeLinecap="round" />
      </g>

      <g className="ch-marble-track__piece ch-marble-track__piece--5">
        <path d="M 104 352 L 268 368 L 240 428 L 72 406 Z" fill="url(#ch-wood-b)" stroke="#111" strokeWidth="2.5" />
      </g>

      {/* Curved tube */}
      <g className="ch-marble-track__piece ch-marble-track__piece--6">
        <path
          d="M 322 418 C 372 448 392 478 362 518 C 332 558 252 548 214 508"
          fill="none"
          stroke="url(#ch-tube)"
          strokeWidth="14"
          strokeLinecap="round"
        />
        <path
          d="M 322 418 C 372 448 392 478 362 518 C 332 558 252 548 214 508"
          fill="none"
          stroke="#111"
          strokeWidth="2.5"
        />
      </g>

      <g className="ch-marble-track__piece ch-marble-track__piece--7">
        <path d="M 64 468 L 210 478 L 186 538 L 38 520 Z" fill="url(#ch-wood-a)" stroke="#111" strokeWidth="2.5" />
      </g>

      {/* Side diverter */}
      <g className="ch-marble-track__piece ch-marble-track__piece--8">
        <path d="M 350 430 L 412 452 L 396 500 L 334 478 Z" fill="#dccbf8" stroke="#111" strokeWidth="2" />
        <text x="373" y="472" textAnchor="middle" fontSize="8" fontFamily="Fredoka, sans-serif" fontWeight="700">
          SIDE
        </text>
      </g>

      {/* Start gate */}
      <g className="ch-marble-track__gate">
        <rect x="44" y="76" width="112" height="28" rx="8" fill="#fff" stroke="#111" strokeWidth="2" />
        <rect
          className="ch-marble-track__gate-bar"
          x="48"
          y="80"
          width="104"
          height="20"
          rx="6"
          fill="#ffd84d"
          stroke="#111"
          strokeWidth="2"
        />
        <text x="100" y="95" textAnchor="middle" fontSize="10" fontFamily="Fredoka, sans-serif" fontWeight="700">
          START GATE
        </text>
      </g>

      {/* Trays */}
      <g className="ch-marble-track__tray ch-marble-track__tray--win" filter="url(#ch-glow-gold)">
        <rect x="134" y="582" width="212" height="62" rx="20" fill="url(#ch-tray-gold)" stroke="#111" strokeWidth="3" />
        <text x="240" y="612" textAnchor="middle" fontSize="12" fontFamily="Fredoka, sans-serif" fontWeight="800">
          ★ GOLDEN TRAY ★
        </text>
        <text x="240" y="628" textAnchor="middle" fontSize="8" fontFamily="Nunito, sans-serif" fill="rgba(17,17,17,0.65)">
          Qualifying communities land here
        </text>
      </g>

      <g className="ch-marble-track__tray ch-marble-track__tray--miss">
        <rect x="344" y="532" width="104" height="50" rx="14" fill="#c4a8f0" stroke="#111" strokeWidth="2.5" />
        <text x="396" y="562" textAnchor="middle" fontSize="9" fontFamily="Fredoka, sans-serif" fontWeight="700">
          SIDE POCKET
        </text>
      </g>

      {/* Bolt details */}
      <g className="ch-marble-track__bolts" aria-hidden="true">
        {[
          [40, 40],
          [440, 40],
          [40, 640],
          [440, 640],
        ].map(([cx, cy], i) => (
          <circle key={i} cx={cx} cy={cy} r="5" fill="#e8e0d4" stroke="#111" strokeWidth="1.5" />
        ))}
      </g>
    </svg>
  );
}