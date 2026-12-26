import { useState } from "react";
import type { PlanOptions } from "@/lib/createTrip";
import { STOPS_PER_DAY } from "@/lib/engine/build";
import { lastDayOf, localToday, tripLength } from "@/lib/engine/time";
import { plural } from "@/lib/format";
import { MAX_TRAVELLERS, MAX_TRIP_DAYS } from "@/lib/parseQuery";
import type { Pace } from "@/lib/types";

const PACE_LABELS: Record<Pace, string> = {
  relaxed: "Relaxed",
  balanced: "Balanced",
  intensive: "Full",
};
const PACES = Object.keys(PACE_LABELS) as Pace[];

type SharedOptions = Omit<PlanOptions, "style">;

interface Props {
  plan: SharedOptions;
  onChange: (patch: Partial<SharedOptions>) => void;
}

/** The questions every way of planning a trip has in common. */
export default function PlanFields({ plan, onChange }: Props) {
  // Holds a last day that can't be used yet, so typing isn't interrupted and the form can reject it.
  const [invalidLastDay, setInvalidLastDay] = useState<string | null>(null);

  function changeFirstDay(start: string) {
    setInvalidLastDay(null);
    onChange({ start });
  }

  function changeLastDay(lastDay: string) {
    const days = tripLength(plan.start, lastDay);
    const isValid = days >= 1 && days <= MAX_TRIP_DAYS;
    setInvalidLastDay(isValid ? null : lastDay);
    if (isValid) onChange({ days });
  }

  return (
    <>
      <label>
        First day
        <input
          type="date"
          required
          min={localToday()}
          value={plan.start}
          onChange={(e) => changeFirstDay(e.target.value)}
        />
      </label>
      <label>
        Last day ({plural(plan.days, "day")})
        <input
          type="date"
          required
          disabled={!plan.start}
          min={plan.start}
          max={lastDayOf(plan.start, MAX_TRIP_DAYS)}
          value={invalidLastDay ?? lastDayOf(plan.start, plan.days)}
          onChange={(e) => changeLastDay(e.target.value)}
        />
      </label>
      <label>
        People
        <select
          value={plan.travellers}
          onChange={(e) => onChange({ travellers: Number(e.target.value) })}
        >
          {Array.from({ length: MAX_TRAVELLERS }, (_, i) => (
            <option key={i}>{i + 1}</option>
          ))}
        </select>
      </label>
      <label>
        Total budget, US$ (optional)
        <input
          type="number"
          min={0}
          inputMode="numeric"
          value={plan.budget}
          onChange={(e) => onChange({ budget: e.target.value })}
        />
      </label>
      <label>
        Pace
        <select
          value={plan.pace}
          onChange={(e) => onChange({ pace: e.target.value as Pace })}
        >
          {PACES.map((pace) => (
            <option key={pace} value={pace}>
              {PACE_LABELS[pace]}, {STOPS_PER_DAY[pace]} stops a day
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
