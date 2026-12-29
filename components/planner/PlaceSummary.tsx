import type { Place } from "@/lib/types";

/** The kind of place, its address, and a warning when its hours aren't known. */
export default function PlaceSummary({ place }: { place: Place }) {
  const { vibe, exposure, address, hours } = place;
  const setting = exposure === "unknown" ? undefined : exposure;
  return (
    <>
      <p className="muted">
        {[vibe, setting, address].filter(Boolean).join(", ")}
      </p>
      {!hours && (
        <p className="muted">
          Opening hours aren't published. Check before you go.
        </p>
      )}
    </>
  );
}
