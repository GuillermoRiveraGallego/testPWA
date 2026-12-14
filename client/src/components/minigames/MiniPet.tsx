/** mysterPou en pequeño (SVG) para los minijuegos 2D. */
export function MiniPet({
  className,
  mood = 'happy',
}: {
  className?: string;
  mood?: 'happy' | 'hurt';
}) {
  return (
    <svg viewBox="0 0 100 92" className={className} aria-hidden="true">
      <ellipse cx="50" cy="88" rx="34" ry="4" fill="rgba(60,40,60,0.18)" />
      <path d="M22 30 18 4l24 16z" fill="#5E5552" />
      <path d="M78 30 82 4 58 20z" fill="#5E5552" />
      <path d="M24 24 22 11l12 9z" fill="#F08C8C" />
      <path d="M76 24 78 11l-12 9z" fill="#F08C8C" />
      <path
        d="M50 16c24 0 40 22 40 46 0 16-12 24-40 24S10 78 10 62c0-24 16-46 40-46z"
        fill="#5E5552"
      />
      <ellipse cx="36" cy="46" rx="11" ry="12" fill="#fff" stroke="#1d1717" strokeWidth="2" />
      <ellipse cx="64" cy="46" rx="11" ry="12" fill="#fff" stroke="#1d1717" strokeWidth="2" />
      {mood === 'hurt' ? (
        <path
          d="M30 41l12 10M42 41 30 51M58 41l12 10M70 41 58 51"
          stroke="#1d1717"
          strokeWidth="3"
          strokeLinecap="round"
        />
      ) : (
        <>
          <circle cx="37" cy="48" r="7" fill="#F2921F" />
          <circle cx="63" cy="48" r="7" fill="#F2921F" />
          <circle cx="37" cy="48" r="4" fill="#1d1717" />
          <circle cx="63" cy="48" r="4" fill="#1d1717" />
          <circle cx="35" cy="45" r="1.8" fill="#fff" />
          <circle cx="61" cy="45" r="1.8" fill="#fff" />
        </>
      )}
      <path
        d={mood === 'hurt' ? 'M43 68c4-3 10-3 14 0' : 'M42 64c4 5 12 5 16 0'}
        fill="none"
        stroke="#1d1717"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M12 58h16M12 64h15M88 58H72M88 64H73"
        stroke="#EDE7E7"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Corazones de vidas. */
export function Lives({ lives, max }: { lives: number; max: number }) {
  return (
    <div className="flex gap-1" aria-label={`${lives} vidas`}>
      {Array.from({ length: max }, (_, i) => (
        <svg
          key={i}
          viewBox="0 0 32 32"
          className={`size-6 transition ${i < lives ? 'text-[#FF6FA8]' : 'scale-75 text-stone-300'}`}
          aria-hidden="true"
        >
          <path
            fill="currentColor"
            d="M16 27.6S3.6 20.4 3.6 11.9C3.6 7.6 6.9 4.4 10.9 4.4c2.2 0 4 1 5.1 2.7 1.1-1.7 2.9-2.7 5.1-2.7 4 0 7.3 3.2 7.3 7.5 0 8.5-12.4 15.7-12.4 15.7z"
          />
        </svg>
      ))}
    </div>
  );
}
