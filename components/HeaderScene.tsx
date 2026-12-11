import React from 'react';
import type { DayPart } from '../services/quotes';
import type { Sky } from '../services/weatherService';

// Light, CSS-only sky behind the Home header: a rising sun in the morning, a bright sun with
// slow rays in the afternoon, a setting sun in the evening, a moon and twinkling stars at night.
// Pure transforms/opacity so it stays smooth on phones; respects reduced motion (see index.html).
const STARS = [
  [8, 18, 1.6, 0], [18, 62, 1.2, 1.2], [27, 30, 2, 0.6], [36, 78, 1.4, 2], [44, 14, 1.1, 1.6],
  [52, 52, 1.8, 0.3], [61, 24, 1.3, 2.4], [69, 70, 1.6, 0.9], [77, 40, 1.1, 1.9], [85, 16, 2, 1.1],
  [91, 58, 1.3, 2.7], [13, 84, 1.1, 0.4], [57, 88, 1.4, 1.4], [33, 46, 1, 2.2],
];

// Light weather layer over the sky: drops for rain, flakes for snow, extra clouds, fog bands, a flash for storms.
const DROPS = Array.from({ length: 22 }, (_, i) => [(i * 37) % 100, (i * 53) % 100 / 100, 0.6 + ((i * 17) % 10) / 20]);
const WeatherLayer: React.FC<{ sky: Sky }> = ({ sky }) => (
  <>
    {(sky === 'cloudy' || sky === 'rain' || sky === 'storm' || sky === 'snow') && (
      <><span className="cloud cloud-c" /><span className="cloud cloud-d" /></>
    )}
    {(sky === 'rain' || sky === 'storm') && DROPS.map(([x, delay, dur], i) => (
      <span key={i} className="rain-drop" style={{ left: `${x}%`, animationDelay: `${delay}s`, animationDuration: `${dur}s` }} />
    ))}
    {sky === 'snow' && DROPS.map(([x, delay, dur], i) => (
      <span key={i} className="snow-flake" style={{ left: `${x}%`, animationDelay: `${delay * 4}s`, animationDuration: `${dur * 6}s` }} />
    ))}
    {sky === 'fog' && <><span className="fog-band fog-a" /><span className="fog-band fog-b" /></>}
    {sky === 'storm' && <span className="lightning" />}
  </>
);

const HeaderScene: React.FC<{ part: DayPart; sky?: Sky | null }> = ({ part, sky }) => (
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
        <span className={`sun sun-${part} ${sky && sky !== 'clear' ? 'sun-dim' : ''}`} />
        {part === 'afternoon' && <span className="sun-rays" />}
        <span className="cloud cloud-a" />
        <span className="cloud cloud-b" />
      </>
    )}
    {sky && sky !== 'clear' && <WeatherLayer sky={sky} />}
    <span className="sky-haze" />
  </div>
);

export default HeaderScene;
