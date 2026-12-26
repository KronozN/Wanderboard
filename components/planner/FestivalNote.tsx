import { dateLabel } from "@/lib/engine/time";
import { timeAgo } from "@/lib/format";
import type { Festival } from "@/lib/types";

function describeDates({ from, to, recurring }: Festival): string {
  if (recurring)
    return `Usually falls between ${from} and ${to} (month-day). This year's dates have not been verified.`;
  return from === to
    ? dateLabel(from)
    : `${dateLabel(from)} to ${dateLabel(to)}`;
}

export default function FestivalNote({ festival }: { festival: Festival }) {
  const { name, venue, blurb, recurring, url, source, checkedAt } = festival;
  return (
    <details className="fest">
      <summary>
        🏮 {name}
        {recurring && " (dates not confirmed)"}
      </summary>
      <p>{blurb}</p>
      <p>
        {describeDates(festival)}
        {venue && `, ${venue}`}.
      </p>
      <p className="muted">
        Source: {source ?? "unknown"}.{" "}
        {checkedAt
          ? `Checked ${timeAgo(checkedAt)}.`
          : "Not checked against an official source."}
      </p>
      {url && (
        <a href={url} target="_blank" rel="noreferrer">
          Event details and tickets
        </a>
      )}
    </details>
  );
}
