import { forecastConfidence, type Confidence } from "@/lib/engine/confidence";
import { hhmm } from "@/lib/engine/time";
import { isWet } from "@/lib/engine/weather";
import { timeAgo } from "@/lib/format";
import type { Forecast } from "@/lib/types";

/** The hours a traveller is likely to be out. LAST_HOUR runs until 22:00. */
const FIRST_HOUR = 8;
const LAST_HOUR = 21;

const RELIABILITY: Record<Confidence, string> = {
  high: "High confidence: this day is close.",
  medium: "Medium confidence: this is still a few days away and may change.",
  low: "Low confidence: this is over a week away and often changes. Check again nearer the day.",
};

interface Props {
  date: string;
  today: string;
  forecast: Forecast | null;
  error: string;
}

function summarise({ date, today, forecast, error }: Props): string {
  if (error) return error;
  if (!forecast) return "Checking the forecast…";
  if (date < today) return "This day has passed.";

  const hours = (forecast.days[date] ?? []).filter(
    ({ h }) => h >= FIRST_HOUR && h <= LAST_HOUR,
  );
  if (!hours.length)
    return "Too far ahead for a forecast. It appears about two weeks before.";

  const wetHours = hours.filter(isWet);
  if (!wetHours.length)
    return `No significant rain expected between ${hhmm(FIRST_HOUR * 60)} and ${hhmm((LAST_HOUR + 1) * 60)}.`;
  const from = wetHours[0].h;
  const until = wetHours[wetHours.length - 1].h + 1;
  return `Rain likely between ${hhmm(from * 60)} and ${hhmm(until * 60)}.`;
}

export default function WeatherSummary(props: Props) {
  const { date, today, forecast } = props;
  const hasForecast = date >= today && !!forecast?.days[date]?.length;
  return (
    <section>
      <h2>Weather</h2>
      <p>{summarise(props)}</p>
      {hasForecast && <p>{RELIABILITY[forecastConfidence(date, today)]}</p>}
      {forecast?.incompleteDates?.includes(date) && (
        <p>
          Some rain or wind figures are missing for this day, so a problem could
          be missed.
        </p>
      )}
      {forecast && (
        <p className="muted">
          Weather data by{" "}
          {forecast.sourceUrl ? (
            <a href={forecast.sourceUrl} target="_blank" rel="noreferrer">
              {forecast.source}
            </a>
          ) : (
            forecast.source
          )}
          , updated {timeAgo(forecast.fetchedAt)}.
        </p>
      )}
    </section>
  );
}
