"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useLibrary } from "@/components/LibraryProvider";
import { emailSignInLink, goToGoogleSignIn } from "@/lib/account";
import { errorMessage } from "@/lib/client";

const LINK_FAILED =
  "That sign-in didn't work. Links can be used once and expire after 10 minutes, so ask for a new one.";

export default function SignIn({ failed }: { failed: boolean }) {
  const { account } = useLibrary();
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(failed ? LINK_FAILED : "");

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(errorMessage(e));
    }
    setBusy(false);
  }

  function sendLink(event: FormEvent) {
    event.preventDefault();
    run(async () => {
      await emailSignInLink(email);
      setSentTo(email);
    });
  }

  if (!account) return <p className="muted">Loading…</p>;
  if (!account.available)
    return (
      <p>
        Accounts aren't available here. You can still{" "}
        <Link href="/plan">plan a trip</Link>, and it stays in this browser.
      </p>
    );
  if (account.user)
    return (
      <p>
        You're signed in as {account.user.email}.{" "}
        <Link href="/trips">See your trips</Link>
      </p>
    );

  return (
    <>
      <p>
        Keep your trips in an account and open them on any device. You can also
        plan without one. New here? Signing in creates your account.
      </p>
      {error && (
        <p className="banner" role="alert">
          {error}
        </p>
      )}
      {sentTo ? (
        <div role="status">
          <p>
            We sent a sign-in link to {sentTo}. It works once, for 10 minutes.
            Open it in this browser.
          </p>
          <button onClick={() => setSentTo("")}>Use another address</button>
        </div>
      ) : (
        <form className="fields" onSubmit={sendLink}>
          <label>
            Email
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <button className="go" disabled={busy}>
            Email me a sign-in link
          </button>
        </form>
      )}
      {account.google && (
        <p>
          <button onClick={() => run(goToGoogleSignIn)} disabled={busy}>
            Continue with Google
          </button>
        </p>
      )}
    </>
  );
}
