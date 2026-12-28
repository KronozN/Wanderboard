import type { DisruptionSearch } from "@/lib/disruption";
import { officialPages } from "@/lib/officialAlerts";
import type { Location } from "@/lib/types";

interface Props {
  /** null while loading. */
  search: DisruptionSearch | null;
  location: Location;
}

/** Says what was checked, so that silence isn't mistaken for "no disruptions". */
export default function DisruptionCoverage({ search, location }: Props) {
  if (!search) return <p className="muted">Checking for disruptions…</p>;
  const { sources, warnings } = search;
  const { transport } = officialPages(location);
  return (
    <>
      {warnings.map((warning) => (
        <p key={warning}>{warning}</p>
      ))}
      {sources.map(({ covers, credit, url }) => (
        <p key={covers} className="muted">
          Checked for disruptions to {covers}. {credit}.{" "}
          <a href={url} target="_blank" rel="noreferrer">
            All service updates
          </a>
        </p>
      ))}
      {!sources.length && (
        <p>
          We can't check for transport disruptions here.{" "}
          {transport ? (
            <a href={transport} target="_blank" rel="noreferrer">
              Check the official service updates
            </a>
          ) : (
            "Check with the operator before you travel."
          )}
        </p>
      )}
    </>
  );
}
