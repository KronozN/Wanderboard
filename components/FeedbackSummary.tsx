import { useState } from "react";
import { useLibrary } from "@/components/LibraryProvider";
import { plural } from "@/lib/format";

/** Says that feedback shapes the plan, and lets the traveller start afresh. */
export default function FeedbackSummary() {
  const { library, clearFeedback } = useLibrary();
  const [confirming, setConfirming] = useState(false);
  const count = library?.feedback.length ?? 0;
  if (!count) return null;

  async function forget() {
    await clearFeedback();
    setConfirming(false);
  }

  return (
    <div className="row muted feedback" role="group" aria-label="Your feedback">
      <span>Uses your feedback on {plural(count, "place")}.</span>
      {confirming ? (
        <>
          <button type="button" onClick={() => setConfirming(false)} autoFocus>
            Keep it
          </button>
          <button type="button" onClick={forget}>
            Yes, forget all of it
          </button>
        </>
      ) : (
        <button type="button" onClick={() => setConfirming(true)}>
          Forget my feedback
        </button>
      )}
    </div>
  );
}
