import type { Location } from "@/lib/types";

const EXAMPLES = [
  "Weekend in Sydney",
  "Three days exploring Melbourne",
  "Culture in Kathmandu",
  "Nature and food in Hobart",
];

interface Props {
  query: string;
  suggestions: Location[];
  showExamples: boolean;
  onQueryChange: (query: string) => void;
  onChoose: (location: Location) => void;
}

export default function DestinationSearch({
  query,
  suggestions,
  showExamples,
  onQueryChange,
  onChoose,
}: Props) {
  return (
    <section className="hero">
      <h1>Where to next?</h1>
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
                <button onClick={() => onChoose(location)}>
                  {location.label}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {showExamples && (
        <div className="chips">
          {EXAMPLES.map((example) => (
            <button key={example} onClick={() => onQueryChange(example)}>
              {example}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
