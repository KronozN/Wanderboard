import { formatDateTime } from "@/lib/format";
import type { Version } from "@/lib/types";

interface Props {
  history: Version[];
  onRestore: (index: number) => void;
}

/** Newest first. */
export default function VersionHistory({ history, onRestore }: Props) {
  if (!history.length) return null;
  return (
    <section>
      <h2>Earlier versions</h2>
      <ul className="history">
        {history
          .map((version, i) => (
            <li key={version.at}>
              <span>
                {version.label}
                <br />
                <small>{formatDateTime(version.at)}</small>
              </span>
              <button onClick={() => onRestore(i)}>Restore</button>
            </li>
          ))
          .reverse()}
      </ul>
    </section>
  );
}
