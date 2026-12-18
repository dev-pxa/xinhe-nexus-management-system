const outlines = {
  company: (
    <path d="M2 21h20M4 21V3h11v18m0-13h5v13M8 7h3m-3 4h3m-3 4h3m6-3h1m-1 4h1" />
  ),
  layers: (
    <path d="M12 2 1.5 7.5 12 13l10.5-5.5L12 2Zm-8.5 9-2 1.1L12 17.6l10.5-5.5-2-1.1m-17 4.7-2 1.1L12 22l10.5-5.2-2-1.1" />
  ),
  database: (
    <>
      <ellipse cx="12" cy="5.5" rx="8.7" ry="3.3" />
      <path d="M3.3 5.5v13c0 4.4 17.4 4.4 17.4 0v-13m0 6.5c0 4.4-17.4 4.4-17.4 0" />
    </>
  ),
  coins: (
    <>
      <ellipse cx="14.6" cy="4.4" rx="7.4" ry="2.9" />
      <ellipse cx="8.9" cy="12.9" rx="6.9" ry="2.9" />
      <path d="M7.2 4.4V10M22 4.4v12.2q0 2.3-6.2 2.8M22 8.5q0 2.4-8 2.7M22 12.7q0 2.1-6.2 2.6M2 12.9v7c0 3.7 13.8 3.7 13.8 0v-7m0 3.5c0 3.8-13.8 3.8-13.8 0" />
    </>
  ),
};
export function SymbolIcon({ name }: { name: keyof typeof outlines }) {
  return (
    <svg
      className="usage-symbol"
      aria-hidden="true"
      width="1em"
      height="1em"
      viewBox="0 0 24 24"
      stroke="currentColor"
      fill="none"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {outlines[name]}
    </svg>
  );
}
