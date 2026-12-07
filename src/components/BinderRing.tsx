import { useId } from 'react';

/**
 * A photo-like chrome binder ring crossing the spine:
 * two punched holes (one per page) and a polished ring arching over the gap between them.
 *
 * The metal is NOT a soft gradient. Like a polished chrome rod, it is built from hard-edged bands:
 * a near-black body, a bright reflection band, sharp white highlight streaks and a few
 * specular hot spots. Each band is the same arc, nudged up or down and clipped with dashes.
 * Drawn in SVG so it stays sharp at any size.
 */
export default function BinderRing({ className }: { className?: string }) {
  const id = useId().replace(/:/g, '');
  const shadow = `ring-shadow-${id}`;

  // ring path: leaves the left hole, arches up over the spine, drops into the right hole
  const arc = 'M24 26 C 28 14, 72 14, 76 26';
  // the same arc moved by dy (a parallel band on the rod), shown only where dash says
  const band = (dy: number, width: number, color: string, dash?: string, cap: 'round' | 'butt' = 'round') => (
    <path
      d={arc}
      transform={`translate(0 ${dy})`}
      fill="none"
      stroke={color}
      strokeWidth={width}
      strokeLinecap={cap}
      pathLength={100}
      strokeDasharray={dash}
    />
  );

  return (
    <svg className={className} viewBox="0 0 100 40" aria-hidden="true" focusable="false">
      <defs>
        <filter id={shadow} x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="0.7" />
        </filter>
      </defs>

      {/* punched holes: flat black with a crisp cut edge in the paper */}
      {[24, 76].map((cx) => (
        <g key={cx}>
          <ellipse cx={cx} cy="26.4" rx="4" ry="3.4" fill="#fff" opacity="0.85" />
          <ellipse cx={cx} cy="26" rx="3.6" ry="3" fill="#0a0a0b" />
          <path d={`M${cx - 2.9} 27.2 Q ${cx} 29.4 ${cx + 2.9} 27.2`} fill="none" stroke="#33363a" strokeWidth="0.45" />
        </g>
      ))}

      {/* cast shadow: the ring is seen in perspective, so light from above lays its shadow
          flat on the paper as a straight line between the two holes */}
      <path d="M23 28.4 L77 28.4" fill="none" stroke="#000" strokeOpacity="0.35" strokeWidth="1.8" strokeLinecap="round" filter={`url(#${shadow})`} />
      <path d="M26 28.2 L74 28.2" fill="none" stroke="#000" strokeOpacity="0.25" strokeWidth="0.7" strokeLinecap="round" />

      {/* rod body: black outline, steel-gray body */}
      {band(0, 3.9, '#08090a')}
      {band(0, 3.1, '#5e636a')}

      {/* the dark core reflection running through the middle of the rod */}
      {band(0.3, 1.2, '#121417', '3 94', 'butt')}

      {/* bright upper band: pale chrome with hard edges, broken where the rod turns */}
      {band(-0.75, 1.2, '#c9ced4', '2 6 44 3 8 4 30 100')}

      {/* bright lower rim (light bounced off the paper) */}
      {band(1.2, 0.55, '#dfe3e7', '10 6 50 100', 'butt')}

      {/* highlights: long white streaks, a wider short core inside a thin long line so they taper */}
      {band(-0.85, 0.28, '#ffffff', '0 10 36 4 20 100')}
      {band(-0.85, 0.62, '#ffffff', '0 16 20 18 9 100')}
      {band(1.25, 0.22, '#ffffff', '0 24 30 100')}

      {/* specular hot spots */}
      <ellipse cx="41" cy="17.05" rx="1.8" ry="0.5" fill="#fff" transform="rotate(-9 41 17.05)" />
      <ellipse cx="62" cy="17.35" rx="0.8" ry="0.3" fill="#fff" transform="rotate(12 62 17.35)" />
      <circle cx="28.6" cy="20.6" r="0.4" fill="#fff" />

      {/* where the ring enters each hole, it disappears into the dark */}
      <ellipse cx="24" cy="26.6" rx="2.1" ry="1" fill="#050506" />
      <ellipse cx="76" cy="26.6" rx="2.1" ry="1" fill="#050506" />
    </svg>
  );
}
