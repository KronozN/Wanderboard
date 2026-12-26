import type { OverBudgetResult } from "@/hooks/useAutoPlan";
import { groupBudget, groupCost } from "@/lib/cost";
import { formatNumber, plural } from "@/lib/format";
import type { Trip } from "@/lib/types";

const describe = (trip: Trip) =>
  `${plural(trip.days.length, "day")} for about US$${formatNumber(groupCost(trip))}`;

interface Props {
  result: OverBudgetResult;
  onChoose: (trip: Trip) => void;
}

/** Shown when the request isn't feasible, with the closest plans that are. */
export default function OverBudget({ result, onChoose }: Props) {
  const { cheapest, shorter } = result;
  return (
    <section className="adapt" aria-label="Budget check" role="status">
      <h2>Your budget doesn't cover this trip</h2>
      <p>
        The cheapest plan we found is {describe(cheapest)}, for{" "}
        {plural(cheapest.travellers, "person", "people")}. Your budget is US$
        {formatNumber(groupBudget(cheapest) ?? 0)}.
        {!shorter && " Even one day would cost more than that."}
      </p>
      <div className="row">
        {shorter && (
          <button className="go" onClick={() => onChoose(shorter)}>
            Plan {describe(shorter)}
          </button>
        )}
        <button onClick={() => onChoose(cheapest)}>
          Go over budget: {describe(cheapest)}
        </button>
      </div>
      <p className="muted">Or change your answers above and try again.</p>
    </section>
  );
}
