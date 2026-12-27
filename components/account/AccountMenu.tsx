"use client";
import Link from "next/link";
import { useState } from "react";
import { useLibrary } from "@/components/LibraryProvider";
import { signOut } from "@/lib/account";

/** Shows nothing where accounts aren't set up. */
export default function AccountMenu() {
  const { account } = useLibrary();
  const [failed, setFailed] = useState(false);
  if (!account?.available) return null;
  if (!account.user) return <Link href="/sign-in">Sign in</Link>;
  return (
    <div className="account">
      <span className="muted">{account.user.email}</span>
      <Link href="/account">Account</Link>
      <button onClick={() => signOut().catch(() => setFailed(true))}>
        {failed ? "Try signing out again" : "Sign out"}
      </button>
    </div>
  );
}
