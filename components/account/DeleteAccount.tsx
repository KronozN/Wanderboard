import { useState } from "react";
import { deleteAccount } from "@/lib/account";
import { errorMessage } from "@/lib/client";

export default function DeleteAccount() {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      await deleteAccount();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  function cancel() {
    setConfirming(false);
    setError("");
  }

  return (
    <section className="notice" aria-labelledby="delete-account">
      <h2 id="delete-account">Delete your account</h2>
      <p>
        This deletes your account, your trips with their earlier versions, your
        saved places and your feedback, on every device. Trips kept only in a
        browser stay there.
      </p>
      {confirming ? (
        <>
          <p role="alert">
            <strong>This can't be undone.</strong> Delete everything in your
            account?
          </p>
          <div className="choices">
            <button onClick={cancel} disabled={busy} autoFocus>
              Keep my account
            </button>
            <button onClick={confirm} disabled={busy}>
              {busy ? "Deleting…" : "Yes, delete everything"}
            </button>
          </div>
        </>
      ) : (
        <button onClick={() => setConfirming(true)}>Delete my account</button>
      )}
      {error && <p role="alert">Your account was not deleted. {error}</p>}
    </section>
  );
}
