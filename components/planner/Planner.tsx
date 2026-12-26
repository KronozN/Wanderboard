"use client";
import Link from "next/link";
import { useTrip } from "@/hooks/useTrip";
import Workspace from "./Workspace";

export default function Planner({ id }: { id: string }) {
  const { opened, missing, error, saveStatus, reload, save, restore } =
    useTrip(id);
  if (missing)
    return (
      <>
        <h1>Trip not found</h1>
        <p>
          It may have been deleted, or be in another browser or account.{" "}
          <Link href="/trips">See your trips</Link>
        </p>
      </>
    );

  return (
    <>
      {error && (
        <div className="banner" role="alert">
          <p>This trip could not be loaded. {error}</p>
          <button onClick={reload}>Try again</button>
        </div>
      )}
      {opened ? (
        <Workspace
          {...opened}
          saveStatus={saveStatus}
          onSave={save}
          onRestore={restore}
        />
      ) : (
        !error && <p className="muted">Loading…</p>
      )}
    </>
  );
}
