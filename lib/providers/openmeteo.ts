import type { Forecast } from "../types";
import { requestJson } from "./request";
import { PublicError } from "../errors";
import { type WeatherProvider } from "./types";

const CACHE_SECONDS = 30 * 60;
const FREE_SERVER = "https://api.open-meteo.com";
const COMMERCIAL_SERVER = "https://customer-api.open-meteo.com";

/** Parallel arrays: index i of each one describes the hour at time[i]. */
interface HourlyResponse {
  time: string[];
  precipitation_probability: (number | null)[];
  precipitation: (number | null)[];
  weather_code: (number | null)[];
  wind_gusts_10m: (number | null)[];
}

function groupByDate(
  hourly: HourlyResponse,
): Pick<Forecast, "days" | "incompleteDates"> {
  const days: Forecast["days"] = {};
  const incompleteDates = new Set<string>();
  hourly.time.forEach((time, i) => {
    const code = hourly.weather_code[i];
    if (code == null) return; // past the model's horizon
    const date = time.slice(0, 10);
    const prob = hourly.precipitation_probability[i];
    const mm = hourly.precipitation[i];
    const gust = hourly.wind_gusts_10m[i];
    if (prob == null || mm == null || gust == null) incompleteDates.add(date);
    (days[date] ??= []).push({
      h: Number(time.slice(11, 13)),
      prob: prob ?? 0,
      mm: mm ?? 0,
      code,
      gust: gust ?? 0,
    });
  });
  return { days, incompleteDates: [...incompleteDates] };
}

// Open-Meteo, 16-day horizon. Without a key it uses the free server, which is for non-commercial use only.
export const openMeteo: WeatherProvider = {
  name: "Open-Meteo",
  async forecast({ lat, lng }) {
    const key = process.env.OPEN_METEO_API_KEY;
    const params = new URLSearchParams({
      latitude: String(lat),
      longitude: String(lng),
      timezone: "auto",
      forecast_days: "16",
      hourly:
        "precipitation_probability,precipitation,weather_code,wind_gusts_10m",
      ...(key && { apikey: key }),
    });
    const { body, fetchedAt } = await requestJson<{
      hourly?: HourlyResponse;
      timezone?: string;
    }>(
      "The weather service",
      `${key ? COMMERCIAL_SERVER : FREE_SERVER}/v1/forecast?${params}`,
      { next: { revalidate: CACHE_SECONDS } },
    );
    if (!Array.isArray(body.hourly?.time))
      throw new PublicError("The weather service sent an unexpected response");
    return {
      ...groupByDate(body.hourly),
      timeZone: body.timezone,
      source: "Open-Meteo",
      sourceUrl: "https://open-meteo.com/",
      fetchedAt,
    };
  },
};
