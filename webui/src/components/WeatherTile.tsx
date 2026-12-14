import { useEffect, useState } from 'react';
import { Cloud, CloudRain, Snowflake, Sun } from 'lucide-react';
import { readStoredJson, writeStoredJson } from '../data/customize';
import { fetchWeatherJson, searchWeatherCities, type WeatherCity } from '../data/weather';

type Forecast = { placeKey: string; temp: number; code: number; time: number };
const refreshInterval = 30 * 60 * 1000;

async function forecast(city: string, place: WeatherCity | null, signal: AbortSignal): Promise<Forecast> {
  const placeKey = String(place?.id ?? city);
  const cached = readStoredJson<Forecast | null>('cuqui.forecast', null);
  if (cached?.placeKey === placeKey && Date.now() - cached.time < refreshInterval) return cached;

  // Older profiles saved only the city name.
  const location = place ?? (await searchWeatherCities(city, signal))[0];
  if (!location) throw new Error('Choose a city in Customize');
  const params = new URLSearchParams({
    latitude: String(location.latitude),
    longitude: String(location.longitude),
    current: 'temperature_2m,weather_code',
  });
  const { current } = await fetchWeatherJson('https://api.open-meteo.com/v1/forecast?' + params, signal);
  if (!Number.isFinite(current?.temperature_2m) || !Number.isInteger(current?.weather_code)) {
    throw new Error('Weather unavailable');
  }
  const data = { placeKey, temp: current.temperature_2m, code: current.weather_code, time: Date.now() };
  if (!signal.aborted) writeStoredJson('cuqui.forecast', data);
  return data;
}

export function WeatherTile({ city, place, alerts, fahrenheit }: {
  city: string; place: WeatherCity | null; alerts: boolean; fahrenheit: boolean;
}) {
  const [data, setData] = useState<Forecast>();
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    let updating = false;
    async function update() {
      if (document.hidden || updating) return;
      updating = true;
      try {
        const next = await forecast(city, place, controller.signal);
        if (controller.signal.aborted) return;
        setData(next);
        setError('');
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Weather unavailable');
      } finally {
        updating = false;
      }
    }
    void update();
    const timer = window.setInterval(update, refreshInterval);
    document.addEventListener('visibilitychange', update);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [city, place]);

  const code = data?.code ?? 0;
  const snow = (code >= 71 && code <= 77) || code === 85 || code === 86;
  const condition = code >= 95 ? 'Thunderstorms' : snow ? 'Snow' : code >= 51 ? 'Rain'
    : code >= 45 ? 'Fog' : code >= 2 ? 'Cloudy' : 'Clear';
  const Icon = snow ? Snowflake : code >= 51 ? CloudRain : code >= 2 ? Cloud : Sun;
  const temperature = data ? Math.round(fahrenheit ? data.temp * 1.8 + 32 : data.temp) : 0;
  useEffect(() => {
    if (!alerts || !data || error || code < 51 || !('Notification' in window) ||
        Notification.permission !== 'granted' || document.hidden) return;
    const key = 'cuqui.lastWeatherAlert';
    const last = readStoredJson<Forecast | null>(key, null);
    if (last?.placeKey === data.placeKey && last.code === code && Date.now() - last.time < 3 * 3600000) return;
    try {
      new Notification(city, { body: condition + ' now', tag: 'cuqui-weather' });
      writeStoredJson(key, { ...data, time: Date.now() });
    } catch { /* The tile still shows current conditions. */ }
  }, [alerts, city, data, code, condition, error]);

  return <div className="weather" role="status">
    {data && <>
      <Icon size={21} aria-hidden="true" />
      <span>{temperature}&deg;{fahrenheit ? 'F' : 'C'} &middot; {condition}</span>
    </>}
    <span>{city}</span>
    {error ? <small>{data ? 'Weather could not refresh' : error}</small> :
      !data && <small>Loading weather&hellip;</small>}
    <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>
  </div>;
}
