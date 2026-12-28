const MS_PER_MINUTE = 60_000;
const DEGREES_PER_HOUR = 15;

/** Minutes ahead of UTC at a moment. */
function offsetMinutes(moment: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
  }).formatToParts(moment);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((item) => item.type === type)!.value);
  const local = Date.UTC(
    part("year"),
    part("month") - 1,
    part("day"),
    part("hour"),
    part("minute"),
  );
  return Math.round((local - moment) / MS_PER_MINUTE);
}

interface Zone {
  timeZone?: string;
  lng: number;
}

/** Without a time zone, estimated from the longitude, which can be an hour or two off. */
const offsetAt = (moment: number, { timeZone, lng }: Zone) =>
  timeZone
    ? offsetMinutes(moment, timeZone)
    : Math.round(lng / DEGREES_PER_HOUR) * 60;

/** The date on a local calendar at a moment. */
export const dateAt = (moment: number, zone: Zone): string =>
  new Date(moment + offsetAt(moment, zone) * MS_PER_MINUTE)
    .toISOString()
    .slice(0, 10);

/**
 * The moment a local clock shows `minutes` after midnight on `isoDate`, as an ISO time.
 */
export function toMoment(isoDate: string, minutes: number, zone: Zone): string {
  const asUtc = Date.parse(`${isoDate}T00:00:00Z`) + minutes * MS_PER_MINUTE;
  const guess = asUtc - offsetAt(asUtc, zone) * MS_PER_MINUTE;
  // The clocks may change between the guess and the real moment, so look at the offset once more.
  return new Date(asUtc - offsetAt(guess, zone) * MS_PER_MINUTE).toISOString();
}
