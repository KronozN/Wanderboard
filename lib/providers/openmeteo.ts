import type { Forecast } from "../types";
import { ProviderError, type WeatherProvider } from "./types";
// Open-Meteo: no key, 16-day horizon. The free endpoint is for non-commercial use.
export const openMeteo: WeatherProvider = {
  name: "Open-Meteo",
  async forecast(lat, lng) {
    const qs = new URLSearchParams({ latitude: String(lat), longitude: String(lng), timezone: "auto", forecast_days: "16", hourly: "precipitation_probability,precipitation,weather_code,wind_gusts_10m" });
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${qs}`, { next: { revalidate: 1800 }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new ProviderError(`Weather service returned ${res.status}`);
    const h = (await res.json()).hourly;
    if (!Array.isArray(h?.time)) throw new ProviderError("Weather service sent an unexpected response");
    const days: Forecast["days"] = {};
    h.time.forEach((t: string, i: number) => {
      if (h.weather_code[i] == null) return; // past the model's horizon
      (days[t.slice(0, 10)] ??= []).push({ h: +t.slice(11, 13), prob: h.precipitation_probability[i] ?? 0, mm: h.precipitation[i] ?? 0, code: h.weather_code[i], gust: h.wind_gusts_10m[i] ?? 0 });
    });
    return { days, source: "Open-Meteo", fetchedAt: new Date().toISOString() };
  },
};
