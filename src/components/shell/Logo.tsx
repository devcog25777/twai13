/** A single still line over a horizon: TradingWave's mark. Drawn in ink; inherits currentColor. */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden focusable="false" className="text-fg">
      <rect x="1.5" y="1.5" width="29" height="29" rx="3" fill="none" stroke="currentColor" strokeOpacity="0.35" />
      <path d="M5 18c3.2 0 3.6-5 6.8-5s3.6 5 6.8 5 3.6-5 6.8-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M5 23.5h22" stroke="currentColor" strokeOpacity="0.35" strokeLinecap="round" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="flex items-baseline gap-1.5 text-[15px] font-semibold tracking-tight text-fg">
      TradingWave
      <span className="font-mono text-[10px] font-medium tracking-[0.14em] text-fg-muted">AI</span>
    </span>
  );
}
