import { useCallback, useEffect, useRef, useState } from "react";
import { useLibrary } from "@/components/LibraryProvider";
import { ConflictError, type Backend } from "@/lib/backend";
import { errorMessage } from "@/lib/client";
import { openTrip, type OpenedTrip } from "@/lib/openTrip";
import { toStoredTrip } from "@/lib/storedTrip";
import type { Trip } from "@/lib/types";

export type SaveStatus = "saved" | "saving" | "conflict" | "failed";

/** Loads a trip and saves changes to it. Changes show at once and are saved one at a time, in order. */
export function useTrip(id: string) {
  const { account, backendFor, refresh } = useLibrary();
  const [opened, setOpened] = useState<OpenedTrip | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");

  const backend = useRef<Backend | null>(null);
  /** The revision in storage. The trip on screen can be ahead of it while a save is on its way. */
  const storedRev = useRef(0);
  const queue = useRef(Promise.resolve());
  const waiting = useRef(0);
  /** Goes up on every load, so that results meant for an earlier one are dropped. */
  const load = useRef(0);
  /** Goes up when storage replaces what is on screen, so that edits queued before then are dropped. */
  const replaced = useRef(0);
  /** Set when a save that should have kept a version failed, so that the next one does. */
  const unsavedLabel = useRef<string | undefined>(undefined);

  const reload = useCallback(async () => {
    const current = ++load.current;
    unsavedLabel.current = undefined;
    try {
      const saved = await backend.current!.getTrip(id);
      const next = saved && (await openTrip(saved));
      if (current !== load.current) return;
      storedRev.current = saved?.rev ?? 0;
      setOpened(next);
      setMissing(!next);
      setError("");
    } catch (e) {
      if (current === load.current) setError(errorMessage(e));
    }
  }, [id]);

  const isReady = account !== null;
  useEffect(() => {
    if (!isReady) return;
    backend.current = backendFor(id);
    reload();
    return () => {
      load.current++;
    };
    // backendFor changes with every library update, which must not reload an open trip.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isReady, reload]);

  async function replaceFromStorage() {
    replaced.current++;
    await reload();
  }

  /** Runs changes one after the other, and starts over from storage if somebody else got there first. */
  function enqueue(change: (store: Backend) => Promise<void>) {
    const startedFrom = replaced.current;
    waiting.current++;
    setSaveStatus("saving");
    queue.current = queue.current.then(async () => {
      let status: SaveStatus = "saved";
      try {
        if (startedFrom !== replaced.current) return;
        await change(backend.current!);
      } catch (e) {
        status = e instanceof ConflictError ? "conflict" : "failed";
        if (status === "conflict") await replaceFromStorage();
      } finally {
        waiting.current--;
        // Changes dropped after a conflict must not hide its message.
        if (startedFrom === replaced.current || status !== "saved")
          setSaveStatus(waiting.current ? "saving" : status);
        if (!waiting.current) refresh();
      }
    });
  }

  function save(next: Trip, versionLabel?: string) {
    setOpened((current) => current && { ...current, trip: bumped(next) });
    enqueue(async (store) => {
      const label = versionLabel ?? unsavedLabel.current;
      const rev = storedRev.current;
      unsavedLabel.current = label;
      storedRev.current = await store.updateTrip(id, {
        rev,
        trip: toStoredTrip(next),
        versionLabel: label,
      });
      unsavedLabel.current = undefined;
      if (label) addVersion(rev, label);
    });
  }

  function addVersion(rev: number, label: string) {
    const version = { rev, label, at: new Date().toISOString() };
    setOpened(
      (current) =>
        current && {
          ...current,
          trip: {
            ...current.trip,
            versions: [version, ...current.trip.versions],
          },
        },
    );
  }

  function restore(versionRev: number) {
    enqueue(async (store) => {
      await store.restoreTrip(id, { rev: storedRev.current, versionRev });
      await replaceFromStorage();
      setSaveStatus("saved");
    });
  }

  return { opened, missing, error, saveStatus, reload, save, restore };
}

/** Suggestions made for an earlier revision are refused, so every change counts at once. */
const bumped = (trip: Trip): Trip => ({ ...trip, rev: trip.rev + 1 });
