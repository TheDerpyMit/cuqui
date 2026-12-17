export interface WeatherCity {
  id: number;
  name: string;
  region?: string;
  country?: string;
  latitude: number;
  longitude: number;
}

export function formatWeatherCity(city: WeatherCity): string {
  return [...new Set([city.name, city.region, city.country].filter(Boolean))].join(', ');
}

export async function fetchWeatherJson(url: string, signal: AbortSignal) {
  try {
    const response = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch (cause) {
    if (signal.aborted) throw cause;
    throw new Error('Weather service unavailable', { cause });
  }
}

export async function searchWeatherCities(query: string, signal: AbortSignal): Promise<WeatherCity[]> {
  const params = new URLSearchParams({ name: query, count: '6' });
  const { results } = await fetchWeatherJson(
    'https://geocoding-api.open-meteo.com/v1/search?' + params, signal);
  if (!Array.isArray(results)) return [];
  return results.flatMap(place => {
    if (!place || typeof place.name !== 'string' || !Number.isInteger(place.id) ||
        !Number.isFinite(place.latitude) || !Number.isFinite(place.longitude)) return [];
    return [{
      id: place.id,
      name: place.name,
      region: typeof place.admin1 === 'string' ? place.admin1 : undefined,
      country: typeof place.country === 'string' ? place.country : undefined,
      latitude: place.latitude,
      longitude: place.longitude,
    }];
  });
}
