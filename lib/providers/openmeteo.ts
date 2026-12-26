import type { Forecast } from "../types";
import { ProviderError, type WeatherProvider } from "./types";

const TIMEOUT_MS = 8000;
const CACHE_SECONDS = 30 * 60;

/** Parallel arrays: index i of each one describes the hour at time[i]. */
interface HourlyResponse {
  time: string[];
  precipitation_probability: (number | null)[];
  precipitation: (number | null)[];
  weather_code: (number | null)[];
  wind_gusts_10m: (number | null)[];
}

function groupByDate(hourly: HourlyResponse): Forecast["days"] {
  const days: Forecast["days"] = {};
  hourly.time.forEach((time, i) => {
    const code = hourly.weather_code[i];
    if (code == null) return; // past the model's horizon
    const date = time.slice(0, 10);
    (days[date] ??= []).push({
      h: Number(time.slice(11, 13)),
      prob: hourly.precipitation_probability[i] ?? 0,
      mm: hourly.precipitation[i] ?? 0,
      code,
      gust: hourly.wind_gusts_10m[i] ?? 0,
    });
  });
  return days;
}

// Open-Meteo: no key, 16-day horizon. The free endpoint is for non-commercial use.
export const openMeteo: WeatherProvider = {
  name: "Open-Meteo",
  async forecast({ lat, lng }) {
    const params = new URLSearchParams({
      latitude: String(lat),
      longitude: String(lng),
      timezone: "auto",
      forecast_days: "16",
      hourly:
        "precipitation_probability,precipitation,weather_code,wind_gusts_10m",
    });
    const response = await fetch(
      `https://api.open-meteo.com/v1/forecast?${params}`,
      {
        next: { revalidate: CACHE_SECONDS },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    if (!response.ok)
      throw new ProviderError(`Weather service returned ${response.status}`);
    const { hourly } = await response.json();
    if (!Array.isArray(hourly?.time))
      throw new ProviderError("Weather service sent an unexpected response");
    return {
      days: groupByDate(hourly),
      source: "Open-Meteo",
      fetchedAt: new Date().toISOString(),
    };
  },
};
