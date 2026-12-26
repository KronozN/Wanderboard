import Link from "next/link";
import DestinationInput from "@/components/DestinationInput";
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
  showExamples,
  ...inputProps
}: Props) {
  return (
    <section className="hero">
      <h1>Where to next?</h1>
      <DestinationInput {...inputProps} />
      {showExamples && (
        <>
          <div className="chips">
            {EXAMPLES.map((example) => (
              <button
                key={example}
                onClick={() => inputProps.onQueryChange(example)}
              >
                {example}
              </button>
            ))}
          </div>
          <p>
            Short on time? <Link href="/plan">Have a trip planned for you</Link>
            .
          </p>
        </>
      )}
    </section>
  );
}
