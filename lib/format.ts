const LOCALE = "en-AU";
const MS_PER_HOUR = 60 * 60 * 1000;

export const formatNumber = (value: number) => value.toLocaleString(LOCALE);

/** "1 day", "3 days". Give the plural when it isn't formed with an s. */
export const plural = (count: number, one: string, many = `${one}s`): string =>
  `${count} ${count === 1 ? one : many}`;

export const formatClock = (iso: string) =>
  new Date(iso).toLocaleTimeString(LOCALE, {
    hour: "2-digit",
    minute: "2-digit",
  });

export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString(LOCALE, {
    dateStyle: "medium",
    timeStyle: "short",
  });

/** "Mon, 4 Jan". The time zone is that of the place, not the reader. */
export const formatDay = (iso: string, timeZone?: string) =>
  new Date(iso).toLocaleDateString(LOCALE, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone,
  });

export function timeAgo(iso: string): string {
  const hours = Math.floor(
    (Date.now() - new Date(iso).getTime()) / MS_PER_HOUR,
  );
  if (hours < 1) return "under an hour ago";
  if (hours < 48) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} days ago`;
}

/** "Sydney, New South Wales, Australia" becomes "Sydney". */
export const shortPlaceName = (label: string) => label.split(",")[0];
