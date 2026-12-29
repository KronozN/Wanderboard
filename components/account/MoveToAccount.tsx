import { useEffect, useState } from "react";
import { useLibrary } from "@/components/LibraryProvider";
import type { Library } from "@/lib/backend";
import { errorMessage } from "@/lib/client";
import { plural } from "@/lib/format";
import { localBackend } from "@/lib/localBackend";
import { moveToAccount } from "@/lib/moveToAccount";

const LIST = new Intl.ListFormat("en");

/** Offers to move what this browser holds. It asks first, because the browser may be shared. */
export default function MoveToAccount() {
  const { refresh } = useLibrary();
  const [local, setLocal] = useState<Library | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const readLocal = async () => setLocal(await localBackend.load());
  useEffect(() => {
    readLocal();
  }, []);

  async function move() {
    setBusy(true);
    setError("");
    try {
      await moveToAccount();
    } catch (e) {
      setError(errorMessage(e));
    }
    await Promise.all([readLocal(), refresh()]);
    setBusy(false);
  }

  if (!local) return null;
  const contents = [
    local.trips.length && plural(local.trips.length, "trip"),
    local.saved.length && plural(local.saved.length, "saved place"),
    local.feedback.length &&
      `feedback on ${plural(local.feedback.length, "place")}`,
  ].filter((item) => typeof item === "string");
  if (!contents.length) return null;
  return (
    <section className="notice" aria-label="Move to your account">
      <p>This browser holds {LIST.format(contents)} outside your account.</p>
      <button onClick={move} disabled={busy}>
        {busy ? "Moving…" : "Move to my account"}
      </button>
      {error && <p role="alert">Not everything was moved. {error}</p>}
    </section>
  );
}
