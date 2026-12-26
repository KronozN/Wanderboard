import type { PlanOptions } from "@/lib/createTrip";
import { STOPS_PER_DAY } from "@/lib/engine/build";
import { localToday } from "@/lib/engine/time";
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
  return (
    <>
      <label>
        First day
        <input
          type="date"
          required
          min={localToday()}
          value={plan.start}
          onChange={(e) => onChange({ start: e.target.value })}
        />
      </label>
      <label>
        Days
        <NumberSelect
          max={MAX_TRIP_DAYS}
          value={plan.days}
          onChange={(days) => onChange({ days })}
        />
      </label>
      <label>
        People
        <NumberSelect
          max={MAX_TRAVELLERS}
          value={plan.travellers}
          onChange={(travellers) => onChange({ travellers })}
        />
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

interface NumberSelectProps {
  max: number;
  value: number;
  onChange: (value: number) => void;
}

function NumberSelect({ max, value, onChange }: NumberSelectProps) {
  return (
    <select value={value} onChange={(e) => onChange(Number(e.target.value))}>
      {Array.from({ length: max }, (_, i) => (
        <option key={i}>{i + 1}</option>
      ))}
    </select>
  );
}
