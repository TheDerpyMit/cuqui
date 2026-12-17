import { useEffect, useState } from 'react';
import { formatWeatherCity, searchWeatherCities, type WeatherCity } from '../data/weather';

interface WeatherCityPickerProps {
  city: string;
  onSelect: (city: WeatherCity) => void;
  onRemove: () => void;
}

export function WeatherCityPicker({ city, onSelect, onRemove }: WeatherCityPickerProps) {
  const [input, setInput] = useState('');
  const [result, setResult] = useState<{ query: string; cities: WeatherCity[]; failed?: boolean }>();
  const query = input.trim();
  const current = result?.query === query ? result : undefined;

  useEffect(() => {
    if (query.length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const cities = await searchWeatherCities(query, controller.signal);
        if (!controller.signal.aborted) setResult({ query, cities });
      } catch {
        if (!controller.signal.aborted) setResult({ query, cities: [], failed: true });
      }
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  function select(place: WeatherCity) {
    onSelect(place);
    setInput('');
    setResult(undefined);
  }

  return (
    <div className="weather-picker">
      <div className="weather-picker-current">
        <span><strong>Weather</strong>{city && <small>{city}</small>}</span>
        {city && <button type="button" onClick={onRemove}>Remove city</button>}
      </div>
      <input type="search" className="cuqui-inset" aria-label="Search for a weather city"
        placeholder={city ? 'Change city' : 'Search for a city'} autoComplete="off"
        maxLength={100} value={input} onChange={event => {
          setInput(event.target.value);
          setResult(undefined);
        }}
        onKeyDown={event => {
          if (event.key === 'Escape') setInput('');
          if (event.key === 'Enter' && current?.cities.length === 1) select(current.cities[0]);
        }} />
      {query.length >= 2 && (
        <small role="status">{!current ? 'Searching for cities.' :
          current.failed ? 'City search is unavailable. Edit your search to try again.' :
          current.cities.length ? 'Choose a city below.' : 'No cities found. Try a longer name.'}</small>
      )}
      {current && current.cities.length > 0 && (
        <ul aria-label="Matching cities">
          {current.cities.map(place => <li key={place.id}>
            <button type="button" onClick={() => select(place)}>{formatWeatherCity(place)}</button>
          </li>)}
        </ul>
      )}
    </div>
  );
}
