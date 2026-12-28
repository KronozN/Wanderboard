import type { Entry, HourWeather } from "../types";

export const RAIN = { prob: 60, mm: 0.3 };
export const SEVERE = { gust: 75, thunderstormCode: 95, prob: 40 };

export const isWet = (hour: HourWeather) =>
  hour.prob >= RAIN.prob && hour.mm >= RAIN.mm;

export const hasSevereGusts = (hour: HourWeather) => hour.gust >= SEVERE.gust;

export const isSevere = (hour: HourWeather) =>
  hasSevereGusts(hour) ||
  (hour.code >= SEVERE.thunderstormCode && hour.prob >= SEVERE.prob);

/** The forecast hours that overlap a visit. */
export const hoursDuring = (
  hours: HourWeather[],
  entry: Pick<Entry, "start" | "dur">,
) =>
  hours.filter(
    (hour) =>
      hour.h * 60 < entry.start + entry.dur && (hour.h + 1) * 60 > entry.start,
  );
