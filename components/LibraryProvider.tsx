"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { fetchAccount, NO_ACCOUNT, type Account } from "@/lib/account";
import { accountBackend } from "@/lib/accountBackend";
import type { Backend, Library } from "@/lib/backend";
import { errorMessage } from "@/lib/client";
import { hasLocalTrip, localBackend, onLocalChange } from "@/lib/localBackend";
import { toPlaceRef, type NewTrip } from "@/lib/storedTrip";
import type { Place } from "@/lib/types";

interface LibraryContextValue {
  /** null until we know whether somebody is signed in. */
  account: Account | null;
  /** Trips, saved places and feedback, from the account when signed in and from this browser otherwise. null while loading. */
  library: Library | null;
  error: string;
  refresh: () => Promise<void>;
  /** Rejects when the trip can't be stored. The other changes report through `error`. */
  addTrip: (trip: NewTrip) => Promise<void>;
  deleteTrip: (id: string) => Promise<void>;
  toggleSaved: (place: Place, where: string) => Promise<void>;
  /** null takes the answer back. */
  setFeedback: (place: Place, liked: boolean | null) => Promise<void>;
  clearFeedback: () => Promise<void>;
  /** Where a trip is kept. A signed-in traveller can still open one that is only in this browser. */
  backendFor: (tripId: string) => Backend;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

export function useLibrary(): LibraryContextValue {
  const value = useContext(LibraryContext);
  if (!value) throw new Error("useLibrary needs a LibraryProvider");
  return value;
}

const CHECK_FAILED =
  "We couldn't check whether you're signed in, so this shows what is in this browser. Reload to try again.";
const STILL_CHECKING =
  "Still checking whether you're signed in. Try again in a moment.";

export default function LibraryProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null>(null);
  const [library, setLibrary] = useState<Library | null>(null);
  const [error, setError] = useState("");
  const backend = account?.user ? accountBackend : localBackend;

  useEffect(() => {
    fetchAccount()
      .then(setAccount)
      .catch(() => {
        setAccount(NO_ACCOUNT);
        setError(CHECK_FAILED);
      });
  }, []);

  const refresh = useCallback(async () => {
    try {
      setLibrary(await backend.load());
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [backend]);

  useEffect(() => {
    if (account) refresh();
  }, [account, refresh]);
  useEffect(() => {
    if (account) return onLocalChange(refresh);
  }, [account, refresh]);

  const value = useMemo(() => {
    /** Makes a change, then shows what is really stored, whether or not it worked. */
    async function change(action: () => Promise<void>) {
      if (!account) throw new Error(STILL_CHECKING);
      try {
        await action();
        setError("");
      } finally {
        await refresh();
      }
    }
    const changeOrReport = (action: () => Promise<void>) =>
      change(action).catch((e) => setError(errorMessage(e)));

    const isSaved = (place: Place) =>
      library?.saved.some(({ placeId }) => placeId === place.id);

    return {
      account,
      library,
      error,
      refresh,
      addTrip: (trip: NewTrip) => change(() => backend.createTrip(trip)),
      deleteTrip: (id: string) => changeOrReport(() => backend.deleteTrip(id)),
      toggleSaved: (place: Place, where: string) =>
        changeOrReport(() =>
          isSaved(place)
            ? backend.unsavePlace(place.id)
            : backend.savePlace({ ...toPlaceRef(place), where }),
        ),
      setFeedback: (place: Place, liked: boolean | null) =>
        changeOrReport(() =>
          liked === null
            ? backend.removeFeedback(place.id)
            : backend.giveFeedback({ ...toPlaceRef(place), liked }),
        ),
      clearFeedback: () => changeOrReport(() => backend.clearFeedback()),
      backendFor: (tripId: string) =>
        hasLocalTrip(tripId) ? localBackend : backend,
    };
  }, [account, library, error, refresh, backend]);

  return (
    <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>
  );
}
