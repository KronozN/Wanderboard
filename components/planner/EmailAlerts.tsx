import { useEffect, useState } from "react";
import { useLibrary } from "@/components/LibraryProvider";
import { fetchTripAlerts, setTripAlerts } from "@/lib/account";
import { accountBackend } from "@/lib/accountBackend";
import { errorMessage } from "@/lib/client";

/** Lets a signed-in traveller ask for emails about one trip. Off until they do. */
export default function EmailAlerts({ tripId }: { tripId: string }) {
  const { account, backendFor } = useLibrary();
  const [on, setOn] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const isOffered =
    !!account?.user && account.alerts && backendFor(tripId) === accountBackend;

  useEffect(() => {
    if (isOffered)
      fetchTripAlerts(tripId)
        .then(setOn)
        .catch((e) => setError(errorMessage(e)));
  }, [isOffered, tripId]);

  async function change(next: boolean) {
    setOn(next);
    setError("");
    try {
      await setTripAlerts(tripId, next);
    } catch (e) {
      setOn(!next);
      setError(errorMessage(e));
    }
  }

  if (!isOffered) return null;
  return (
    <section>
      <h2>Email alerts</h2>
      <label className="opt">
        <input
          type="checkbox"
          checked={!!on}
          disabled={on === null}
          onChange={(e) => change(e.target.checked)}
        />
        <span>Email me about problems</span>
      </label>
      <p className="muted">
        We check the weather daily and opening hours a few times, starting a
        week before each day. Your plan never changes without you.
      </p>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
