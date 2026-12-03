// Minimal watchdog mark: a dog's face with wide-open eyes.
export function Logo({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <g fill="currentColor" stroke="var(--logo-cut)" strokeWidth="1.4" strokeLinejoin="round">
        <path d="M7.5 7.5 Q3.5 14 7 20.5 L12 11 Z" />
        <path d="M24.5 7.5 Q28.5 14 25 20.5 L20 11 Z" />
      </g>
      <circle cx="16" cy="18" r="8.5" fill="currentColor" />
      <circle cx="12.7" cy="16.5" r="2.2" fill="var(--logo-cut)" />
      <circle cx="19.3" cy="16.5" r="2.2" fill="var(--logo-cut)" />
      <circle cx="13.2" cy="15.9" r=".7" fill="currentColor" />
      <circle cx="19.8" cy="15.9" r=".7" fill="currentColor" />
      <ellipse cx="16" cy="21.5" rx="2" ry="1.4" fill="var(--logo-cut)" />
    </svg>
  );
}

// Pull request icons: open (green) and merged (purple).
export function PrIcon({ merged = false }) {
  return (
    <svg
      className={merged ? "pr-icon merged" : "pr-icon open"}
      width="16" height="16" viewBox="0 0 16 16"
      fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
      aria-label={merged ? "Merged pull request" : "Open pull request"}
      role="img"
    >
      <circle cx="4" cy="3.5" r="1.75" />
      <circle cx="4" cy="12.5" r="1.75" />
      <path d="M4 5.25 V10.75" />
      {merged ? (
        <>
          <circle cx="12" cy="8.5" r="1.75" />
          <path d="M4 5.25 C4 8.5 7 8.5 10.25 8.5" />
        </>
      ) : (
        <>
          <circle cx="12" cy="12.5" r="1.75" />
          <path d="M12 10.75 V6.25 C12 4.5 11 3.5 9.25 3.5 H8" />
          <path d="M9.75 1.75 L8 3.5 L9.75 5.25" />
        </>
      )}
    </svg>
  );
}