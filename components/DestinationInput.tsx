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
    </div>
  );
}
