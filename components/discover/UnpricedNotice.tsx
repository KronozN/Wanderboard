import { plural } from "@/lib/format";

interface Props {
  count: number;
  included: boolean;
  onChange: (included: boolean) => void;
}

/** An unpublished price is neither cheap nor dear, so the traveller decides what a price limit does with it. */
export default function UnpricedNotice({ count, included, onChange }: Props) {
  if (!count) return null;
  return (
    <p className="row">
      <span>
        {included ? "Including" : "Hiding"} {plural(count, "place")} with no
        published price.
      </span>
      <button onClick={() => onChange(!included)}>
        {included ? "Hide" : "Show"} them
      </button>
    </p>
  );
}
