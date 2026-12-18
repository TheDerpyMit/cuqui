import { useEffect, useState } from 'react';
import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSun, Moon, Snowflake, Sun } from 'lucide-react';
import { readStoredJson, writeStoredJson } from '../data/customize';
import { fetchWeatherJson, searchWeatherCities, type WeatherCity } from '../data/weather';

type Daily = { date: string; high: number; low: number; code: number };
type Forecast = { placeKey: string; temp: number; code: number; day: boolean; days: Daily[]; time: number };
const refreshInterval = 30 * 60 * 1000;


async function forecast(city: string, place: WeatherCity | null, signal: AbortSignal): Promise<Forecast> {
  const placeKey = String(place?.id ?? city);
  const cacheKey = `cuqui.forecast.v2.${placeKey}`;
  const cached = readStoredJson<Forecast | null>(cacheKey, null);
  if (cached?.placeKey === placeKey && Date.now() - cached.time < refreshInterval) return cached;

  const location = place ?? (await searchWeatherCities(city, signal))[0];
  if (!location) throw new Error('Choose a city in Customize');
  const params = new URLSearchParams({
    latitude: String(location.latitude),
    longitude: String(location.longitude),
    current: 'temperature_2m,weather_code,is_day',
    daily: 'temperature_2m_max,temperature_2m_min,weather_code',
    timezone: 'auto',
    forecast_days: '5',
  });
  const { current, daily } = await fetchWeatherJson('https://api.open-meteo.com/v1/forecast?' + params, signal);
  if (!Number.isFinite(current?.temperature_2m) || !Number.isInteger(current?.weather_code)) {
    throw new Error('Weather unavailable');
  }
  const days: Daily[] = (Array.isArray(daily?.time) ? daily.time : []).flatMap((date: unknown, i: number) => {
    const high = daily.temperature_2m_max?.[i], low = daily.temperature_2m_min?.[i], code = daily.weather_code?.[i];
    return typeof date === 'string' && Number.isFinite(high) && Number.isFinite(low) && Number.isInteger(code)
      ? [{ date, high, low, code }] : [];
  });
  const data = { placeKey, temp: current.temperature_2m, code: current.weather_code,
    day: current.is_day !== 0, days, time: Date.now() };
  if (!signal.aborted) writeStoredJson(cacheKey, data);
  return data;
}

function conditions(code: number, day = true) {
  const snow = (code >= 71 && code <= 77) || code === 85 || code === 86;
  if (code >= 95) return { label: 'Thunderstorms', Icon: CloudLightning };
  if (snow) return { label: 'Snow', Icon: Snowflake };
  if (code >= 51) return { label: 'Rain', Icon: CloudRain };
  if (code >= 45) return { label: 'Fog', Icon: CloudFog };
  if (code === 3) return { label: 'Cloudy', Icon: Cloud };
  if (code >= 1) return { label: 'Partly cloudy', Icon: day ? CloudSun : Cloud };
  return { label: 'Clear', Icon: day ? Sun : Moon };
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
  const { label: condition, Icon } = conditions(code, data?.day);
  const temp = (n: number) => Math.round(fahrenheit ? n * 1.8 + 32 : n);
  const today = data?.days[0];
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

  return <div className="home-widget widget-weather" data-sky={code >= 45 ? 'rain' : data?.day === false ? 'night' : code < 2 ? 'clear' : 'cloud'} role="status">
    <div className="weather-main">
      <div>
        <span className="weather-location" title={city}>{place?.name ?? city.split(',')[0]}</span>
        {data && <strong className="weather-temperature">{temp(data.temp)}&deg;<small style={{ fontSize: '.45em' }}>{fahrenheit ? 'F' : 'C'}</small></strong>}
      </div>
      {data && <Icon size={32} aria-hidden="true" />}
    </div>
    {data && <div className="weather-detail">{condition}{today && <span>H:{temp(today.high)}&deg; L:{temp(today.low)}&deg;</span>}</div>}
    {data && data.days.length > 1 && <div className="weather-days">
      {data.days.slice(0, 5).map((d, i) => {
        const DayIcon = conditions(d.code).Icon;
        return <div key={d.date}>
          <span>{i === 0 ? 'Today' : new Date(d.date + 'T12:00:00').toLocaleDateString([], { weekday: 'short' })}</span>
          <DayIcon aria-hidden="true" /><strong>{temp(d.high)}&deg;</strong><span>{temp(d.low)}&deg;</span>
        </div>;
      })}
    </div>}
    {error ? <small>{data ? 'Could not refresh weather' : error}</small> : !data && <small>Loading weather.</small>}
    <a className="weather-credit" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>
  </div>;
}
