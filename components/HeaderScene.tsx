import React from 'react';
import type { DayPart } from '../services/quotes';

// Light, CSS-only sky behind the Home header: a rising sun in the morning, a bright sun with
// slow rays in the afternoon, a setting sun in the evening, a moon and twinkling stars at night.
// Pure transforms/opacity so it stays smooth on phones; respects reduced motion (see index.html).
const STARS = [
  [8, 18, 1.6, 0], [18, 62, 1.2, 1.2], [27, 30, 2, 0.6], [36, 78, 1.4, 2], [44, 14, 1.1, 1.6],
  [52, 52, 1.8, 0.3], [61, 24, 1.3, 2.4], [69, 70, 1.6, 0.9], [77, 40, 1.1, 1.9], [85, 16, 2, 1.1],
  [91, 58, 1.3, 2.7], [13, 84, 1.1, 0.4], [57, 88, 1.4, 1.4], [33, 46, 1, 2.2],
];

const HeaderScene: React.FC<{ part: DayPart }> = ({ part }) => (
  <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
    {part === 'night' ? (
      <>
        {STARS.map(([x, y, size, delay], i) => (
          <span key={i} className="star" style={{ left: `${x}%`, top: `${y}%`, width: size * 2, height: size * 2, animationDelay: `${delay}s` }} />
        ))}
        <span className="moon" />
        <span className="shooting-star" />
      </>
    ) : (
      <>
        <span className={`sun sun-${part}`} />
        {part === 'afternoon' && <span className="sun-rays" />}
        <span className="cloud cloud-a" />
        <span className="cloud cloud-b" />
      </>
    )}
    <span className="sky-haze" />
  </div>
);

export default HeaderScene;
