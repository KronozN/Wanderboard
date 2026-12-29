import Link from "next/link";
import { useEffect, useState } from "react";
import { useLibrary } from "@/components/LibraryProvider";
import { accountBackend } from "@/lib/accountBackend";
import { errorMessage } from "@/lib/client";
import {
  fetchShareToken,
  setTripShared,
  sharedTripUrl,
} from "@/lib/sharedTrip";

/** Lets the owner make a link for viewing the trip, and turn it off again. */
export default function ShareTrip({ tripId }: { tripId: string }) {
  const { account, backendFor } = useLibrary();
  /** undefined while loading, null when the trip isn't shared. */
  const [token, setToken] = useState<string | null>();
  const [message, setMessage] = useState("");
  const isInAccount = !!account?.user && backendFor(tripId) === accountBackend;

  useEffect(() => {
    if (isInAccount)
      fetchShareToken(tripId)
        .then(setToken)
        .catch((e) => setMessage(errorMessage(e)));
  }, [isInAccount, tripId]);

  async function change(on: boolean) {
    const previous = token;
    setToken(undefined);
    setMessage("");
    try {
      setToken(await setTripShared(tripId, on));
    } catch (e) {
      setToken(previous);
      setMessage(errorMessage(e));
    }
  }

  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      setMessage("Link copied.");
    } catch {
      setMessage("Couldn't copy. Select the link and copy it yourself.");
    }
  }

  if (!account?.available) return null;
  const link = token && sharedTripUrl(token);
  return (
    <section>
      <h2>Share this trip</h2>
      {isInAccount ? (
        <>
          <label className="opt">
            <input
              type="checkbox"
              checked={!!token}
              disabled={token === undefined}
              onChange={(e) => change(e.target.checked)}
            />
            <span>Anyone with the link can view</span>
          </label>
          {link && (
            <div className="share">
              <input
                readOnly
                aria-label="Link to this trip"
                value={link}
                onFocus={(e) => e.target.select()}
              />
              <button onClick={() => copy(link)}>Copy link</button>
            </div>
          )}
          <p className="muted">
            They see the trip's name, dates, stops and times, and can't change
            anything. Your notes, bookings and budget stay private. Turning this
            off stops the link for good.
          </p>
        </>
      ) : (
        <p>
          This trip is only in this browser.{" "}
          {account.user ? (
            <Link href="/trips">Move it to your account</Link>
          ) : (
            <Link href="/sign-in">Sign in</Link>
          )}{" "}
          to share it.
        </p>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
