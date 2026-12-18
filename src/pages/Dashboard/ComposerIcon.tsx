export default function ComposerIcon({ generating }: { generating: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      aria-hidden="true"
      focusable="false"
    >
      {generating ? (
        <g fill="currentColor">
          <rect x="5.5" y="4.5" width="4.5" height="15" rx="1.8" />
          <rect x="14" y="4.5" width="4.5" height="15" rx="1.8" />
        </g>
      ) : (
        <path
          d="M12 20V4.5M5 11.5l7-7 7 7"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.65"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}
