// Current weather from Open-Meteo (free, no key). Location comes from the browser only after the
// person taps "Show weather"; coordinates are rounded to ~1 km and cached on the device.
export interface Weather { temp: number; code: number; isDay: boolean; at: number }
export type Sky = 'clear' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'storm';

const LOC_KEY = 'lc_weather_loc';
const CACHE_KEY = 'lc_weather_now';
const MAX_AGE = 15 * 60 * 1000;

export const weatherEnabled = () => !!localStorage.getItem(LOC_KEY);
export const disableWeather = () => { localStorage.removeItem(LOC_KEY); localStorage.removeItem(CACHE_KEY); };

export const skyOf = (code: number): Sky =>
  code >= 95 ? 'storm' : (code >= 71 && code <= 77) || code === 85 || code === 86 ? 'snow'
  : (code >= 51 && code <= 67) || (code >= 80 && code <= 82) ? 'rain'
  : code === 45 || code === 48 ? 'fog' : code >= 2 ? 'cloudy' : 'clear';

export const describe = (code: number) => ({
  0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Cloudy', 45: 'Fog', 48: 'Fog',
  51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain',
  66: 'Freezing rain', 67: 'Freezing rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow',
  80: 'Showers', 81: 'Showers', 82: 'Heavy showers', 85: 'Snow showers', 86: 'Snow showers',
  95: 'Thunderstorm', 96: 'Thunderstorm', 99: 'Thunderstorm',
} as Record<number, string>)[code] || 'Weather';

const askLocation = () => new Promise<{ lat: number; lon: number }>((resolve, reject) => {
  if (!navigator.geolocation) return reject(new Error('Location is not available on this device'));
  navigator.geolocation.getCurrentPosition(
    p => resolve({ lat: Math.round(p.coords.latitude * 100) / 100, lon: Math.round(p.coords.longitude * 100) / 100 }),
    () => reject(new Error('Location permission was not given')),
    { maximumAge: 60 * 60 * 1000, timeout: 15000 },
  );
});

export const enableWeather = async () => {
  const loc = await askLocation();
  localStorage.setItem(LOC_KEY, JSON.stringify(loc));
  return getWeather(true);
};

export const cachedWeather = (): Weather | null => {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch { return null; }
};

export const getWeather = async (force = false): Promise<Weather | null> => {
  const raw = localStorage.getItem(LOC_KEY);
  if (!raw) return null;
  const cached = cachedWeather();
  if (!force && cached && Date.now() - cached.at < MAX_AGE) return cached;
  const { lat, lon } = JSON.parse(raw);
  try {
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,is_day&timezone=auto`);
    if (!res.ok) throw new Error(String(res.status));
    const j = await res.json();
    const w: Weather = { temp: Math.round(j.current.temperature_2m), code: j.current.weather_code, isDay: j.current.is_day === 1, at: Date.now() };
    localStorage.setItem(CACHE_KEY, JSON.stringify(w));
    return w;
  } catch {
    return cached; // offline or blocked: keep the last reading
  }
};
