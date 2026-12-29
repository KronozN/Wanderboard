import { plural } from "@/lib/format";
import type { Location } from "@/lib/types";

interface Props {
  query: string;
  suggestions: Location[];
  onQueryChange: (query: string) => void;
  onChoose: (location: Location) => void;
}

export default function DestinationInput({
  query,
  suggestions,
  onQueryChange,
  onChoose,
}: Props) {
  return (
    <div className="search">
      <input
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        placeholder="Three days exploring Melbourne"
        aria-label="Search for a destination"
        autoComplete="off"
      />
      <p className="unseen" role="status">
        {suggestions.length > 0 &&
          `${plural(suggestions.length, "destination")} found. Press Tab to choose.`}
      </p>
      {suggestions.length > 0 && (
        <ul className="suggest" aria-label="Matching destinations">
          {suggestions.map((location) => (
            <li key={location.id}>
              <button type="button" onClick={() => onChoose(location)}>
                {location.label}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="muted">
        Destinations ©{" "}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          OpenStreetMap contributors
        </a>
      </p>
    </div>
  );
}
