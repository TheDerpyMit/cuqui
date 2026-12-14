import { useEffect, useState } from 'react';
import { Cloud, CloudRain, Snowflake, Sun } from 'lucide-react';
import { readStoredJson, writeStoredJson } from '../data/customize';

type Forecast = { city: string; temp: number; code: number; time: number };
const interval = 30 * 60 * 1000;

async function forecast(city: string, signal: AbortSignal): Promise<Forecast> {
  const cached = readStoredJson<Forecast | null>('cuqui.forecast', null);
  if (cached?.city === city && Date.now() - cached.time < interval) return cached;
  const options = { signal, credentials: 'omit' as const, referrerPolicy: 'no-referrer' as const };
  const places = await fetch(
    'https://geocoding-api.open-meteo.com/v1/search?count=1&name=' + encodeURIComponent(city), options);
  if (!places.ok) throw new Error('Weather unavailable');
  const place = (await places.json()).results?.[0];
  if (!place) throw new Error('Check the city name');
  const params = new URLSearchParams({
    latitude: String(place.latitude), longitude: String(place.longitude),
    current: 'temperature_2m,weather_code',
  });
  const result = await fetch('https://api.open-meteo.com/v1/forecast?' + params, options);
  if (!result.ok) throw new Error('Weather unavailable');
  const { current } = await result.json();
  if (!Number.isFinite(current?.temperature_2m)) throw new Error('Weather unavailable');
  const data = { city, temp: current.temperature_2m, code: current.weather_code, time: Date.now() };
  writeStoredJson('cuqui.forecast', data);
  return data;
}

export function WeatherTile({ city, alerts, fahrenheit }: {
  city: string; alerts: boolean; fahrenheit: boolean;
}) {
  const [data, setData] = useState<Forecast>();
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    async function update() {
      if (document.hidden) return;
      try {
        const next = await forecast(city, controller.signal);
        if (controller.signal.aborted) return;
        setData(next);
        setError('');
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Weather unavailable');
      }
    }
    void update();
    const timer = window.setInterval(update, interval);
    document.addEventListener('visibilitychange', update);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [city]);

  const code = data?.code ?? 0;
  const snow = (code >= 71 && code <= 77) || code === 85 || code === 86;
  const condition = code >= 95 ? 'Thunderstorms' : snow ? 'Snow' : code >= 51 ? 'Rain'
    : code >= 45 ? 'Fog' : code >= 2 ? 'Cloudy' : 'Clear';
  const Icon = snow ? Snowflake : code >= 51 ? CloudRain : code >= 2 ? Cloud : Sun;
  const temperature = data ? Math.round(fahrenheit ? data.temp * 1.8 + 32 : data.temp) : 0;
  useEffect(() => {
    if (!alerts || !data || code < 51 || !('Notification' in window) ||
        Notification.permission !== 'granted' || document.hidden) return;
    const key = 'cuqui.lastWeatherAlert';
    const last = readStoredJson<Forecast | null>(key, null);
    if (last?.city === city && last.code === code && Date.now() - last.time < 3 * 3600000) return;
    try {
      new Notification(city, { body: condition + ' now', tag: 'cuqui-weather' });
      writeStoredJson(key, data);
    } catch { /* The tile still shows current conditions. */ }
  }, [alerts, city, data, code, condition]);
  return <div className="weather" role="status">
    {error || !data ? error || 'Loading weather?' : <>
      <Icon size={21} /> {city} ? {temperature}?{fahrenheit ? 'F' : 'C'} ? {condition}
    </>}
    <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>
  </div>;
}
