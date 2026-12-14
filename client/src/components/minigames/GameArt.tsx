/** Dibujos de los minijuegos (SVG propios). */
export function MemoryArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect
        x="6"
        y="12"
        width="28"
        height="38"
        rx="6"
        fill="#B8A2FF"
        stroke="#6B4FD0"
        strokeWidth="3"
        transform="rotate(-10 20 31)"
      />
      <rect
        x="28"
        y="10"
        width="28"
        height="38"
        rx="6"
        fill="#fff"
        stroke="#6B4FD0"
        strokeWidth="3"
        transform="rotate(8 42 29)"
      />
      <path
        d="M42 22c-3-4-10-4-10 3 0 6 10 11 10 11s10-5 10-11c0-7-7-7-10-3z"
        fill="#FF6FA8"
        transform="rotate(8 42 29)"
      />
    </svg>
  );
}

export function CatchArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <circle cx="20" cy="14" r="8" fill="#FF5E62" stroke="#5B3A2E" strokeWidth="2" />
      <path
        d="M44 6l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"
        fill="#FFD84D"
        stroke="#E0A400"
        strokeWidth="2"
      />
      <path
        d="M8 34h48l-6 22H14z"
        fill="#F2B866"
        stroke="#B9783A"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path d="M8 34c0-8 48-8 48 0" fill="none" stroke="#B9783A" strokeWidth="3" />
      <path
        d="M20 40l3 12M32 40v12M44 40l-3 12"
        stroke="#B9783A"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function JumpArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect
        x="36"
        y="38"
        width="20"
        height="20"
        rx="4"
        fill="#F2B866"
        stroke="#B9783A"
        strokeWidth="3"
      />
      <path d="M38 40l16 16M54 40 38 56" stroke="#B9783A" strokeWidth="2.5" />
      <path d="M8 30 6 14l12 8zM30 30l2-16-12 8z" fill="#5E5552" />
      <path d="M19 18c10 0 15 8 15 16s-5 10-15 10S4 42 4 34s5-16 15-16z" fill="#5E5552" />
      <circle cx="14" cy="30" r="4" fill="#fff" />
      <circle cx="24" cy="30" r="4" fill="#fff" />
      <circle cx="14.5" cy="30.5" r="2" fill="#1d1717" />
      <circle cx="24.5" cy="30.5" r="2" fill="#1d1717" />
      <path
        d="M6 52c6-2 10-8 12-6"
        fill="none"
        stroke="#A07CF2"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="2 5"
      />
    </svg>
  );
}
