import { formatDateTime } from "@/lib/format";
import type { VersionSummary } from "@/lib/types";

interface Props {
  /** Newest first. */
  versions: VersionSummary[];
  onRestore: (rev: number) => void;
}

export default function VersionHistory({ versions, onRestore }: Props) {
  if (!versions.length) return null;
  return (
    <section>
      <h2>Earlier versions</h2>
      <ul className="history">
        {versions.map(({ rev, label, at }) => (
          <li key={rev}>
            <span>
              {label}
              <br />
              <small>{formatDateTime(at)}</small>
            </span>
            <button onClick={() => onRestore(rev)}>Restore</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
