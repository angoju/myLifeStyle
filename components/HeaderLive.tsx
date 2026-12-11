import React, { useEffect, useState } from 'react';
import { Sun, Moon, Cloud, CloudFog, CloudRain, CloudSnow, CloudLightning, MapPin, Loader2 } from 'lucide-react';
import { Weather, Sky, skyOf, describe, getWeather, enableWeather, weatherEnabled, cachedWeather } from '../services/weatherService';

const ICONS: Record<Sky, React.FC<any>> = { clear: Sun, cloudy: Cloud, fog: CloudFog, rain: CloudRain, snow: CloudSnow, storm: CloudLightning };

// Live clock (ticks every second on its own, so the rest of the page doesn't re-render)
// and the current weather, refreshed every 15 minutes and when the app comes back on screen.
const HeaderLive: React.FC<{ onSky: (sky: Sky | null) => void }> = ({ onSky }) => {
  const [now, setNow] = useState(new Date());
  const [weather, setWeather] = useState<Weather | null>(() => (weatherEnabled() ? cachedWeather() : null));
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [error, setError] = useState('');

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (!weatherEnabled()) return;
    const load = () => getWeather().then(w => w && setWeather(w));
    load();
    const t = window.setInterval(load, 15 * 60 * 1000);
    const onShow = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onShow);
    return () => { window.clearInterval(t); document.removeEventListener('visibilitychange', onShow); };
  }, [state]);

  useEffect(() => { onSky(weather ? skyOf(weather.code) : null); }, [weather, onSky]);

  const turnOn = async () => {
    setState('loading'); setError('');
    try { const w = await enableWeather(); setWeather(w); setState('idle'); }
    catch (e: any) { setError(e?.message || 'Could not get weather'); setState('error'); }
  };

  const time = now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const secs = String(now.getSeconds()).padStart(2, '0');
  const sky = weather ? skyOf(weather.code) : null;
  const Icon = sky ? (sky === 'clear' && !weather!.isDay ? Moon : ICONS[sky]) : null;

  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm font-semibold text-white/90">
      <span className="tabular-nums" aria-label={`Time ${time}`}>
        {time.replace(/\s?[AP]M$/i, '')}<span className="text-white/55">:{secs}</span>
        <span className="ml-1 text-xs text-white/70">{(time.match(/[AP]M$/i) || [''])[0]}</span>
      </span>
      {weather && Icon ? (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 backdrop-blur" title={`Updated ${new Date(weather.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`}>
          <Icon size={15} className="weather-icon" /> {weather.temp}° <span className="font-medium text-white/75">{describe(weather.code)}</span>
        </span>
      ) : (
        <button onClick={turnOn} disabled={state === 'loading'} className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-xs backdrop-blur transition hover:bg-white/25">
          {state === 'loading' ? <Loader2 size={13} className="animate-spin" /> : <MapPin size={13} />} {state === 'error' ? 'Try weather again' : 'Show weather'}
        </button>
      )}
      {state === 'error' && <span className="w-full text-[11px] font-medium text-white/70">{error}. You can allow location in your browser settings.</span>}
    </div>
  );
};

export default HeaderLive;
