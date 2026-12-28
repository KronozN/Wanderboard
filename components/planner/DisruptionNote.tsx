import type { Disruption } from "@/lib/disruption";
import { formatDay } from "@/lib/format";

function describeDates({ periods }: Disruption, timeZone?: string): string {
  const [period] = periods;
  if (!period) return "No dates given.";
  const day = (iso: string) => formatDay(iso, timeZone);
  const from = period.from ? `From ${day(period.from)}` : "Now";
  const more = periods.length > 1 ? ", and at other times" : "";
  return period.to
    ? `${from} to ${day(period.to)}${more}.`
    : `${from}, with no end date given${more}.`;
}

interface Props {
  disruption: Disruption;
  timeZone?: string;
}

export default function DisruptionNote({ disruption, timeZone }: Props) {
  const { title, text, url } = disruption;
  return (
    <details className="disruption">
      <summary>
        <span className="warn">Possible disruption:</span> {title}
      </summary>
      <p>{describeDates(disruption, timeZone)}</p>
      {text && text !== title && <p>{text}</p>}
      {url && (
        <a href={url} target="_blank" rel="noreferrer">
          Details from the operator
        </a>
      )}
    </details>
  );
}
