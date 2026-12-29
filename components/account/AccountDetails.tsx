"use client";
import Link from "next/link";
import DeleteAccount from "@/components/account/DeleteAccount";
import { useLibrary } from "@/components/LibraryProvider";

export default function AccountDetails({ deleted }: { deleted: boolean }) {
  const { account } = useLibrary();

  if (!account) return <p className="muted">Loading…</p>;
  if (account.user)
    return (
      <>
        <p>You're signed in as {account.user.email}.</p>
        <DeleteAccount />
      </>
    );
  if (deleted)
    return (
      <p role="status">
        Your account is deleted, with its trips, saved places and feedback. You
        can still <Link href="/plan">plan a trip</Link> without one.
      </p>
    );
  return (
    <p>
      You're not signed in.{" "}
      {account.available && <Link href="/sign-in">Sign in</Link>}
    </p>
  );
}
