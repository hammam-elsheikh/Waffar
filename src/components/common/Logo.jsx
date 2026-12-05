/**
 * Waffer logo (inline SVG approximation of the brand mark).
 * tone="light": for the green panel (bare white leaf, white word, lemon WAFFER)
 * tone="dark" : for light backgrounds (leaf inside a green tile, dark word)
 * Swap the SVG for the official logo file when it is exported from design.
 */
export default function Logo({ variant = 'full', tone = 'light', className = '' }) {
  const mark = (
    <span className="logo__mark" aria-hidden="true">
      <svg viewBox="0 0 48 48" focusable="false">
        <path d="M13 36C10.5 22 20 11 37 11c0 18-9 27-22.5 25.5-.8-.1-1.4-.5-1.5-.5z" fill="currentColor" />
        <path d="M10 40 21.5 28" stroke="var(--color-accent)" strokeWidth="3.4" strokeLinecap="round" fill="none" />
      </svg>
    </span>
  );

  return (
    <span className={`logo logo--${tone} ${className}`} role="img" aria-label="وَفِّر Waffer">
      {variant === 'full' && (
        <span className="logo__word" aria-hidden="true">
          <span className="logo__ar">وَفِّر</span>
          <span className="logo__en">WAFFER</span>
        </span>
      )}
      {mark}
    </span>
  );
}
