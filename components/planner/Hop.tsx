import { duration } from "@/lib/engine/time";
import type { Route, RouteResult } from "@/lib/route";
import { isRoute } from "@/lib/routes";

const DESCRIPTIONS: Record<Route["mode"], string> = {
  walk: "walk",
  transit: "by public transport",
  drive: "by car, without traffic",
};

interface Props {
  /** Undefined until it has been looked up. */
  route?: RouteResult;
  estimate: number;
}

/** How to get to a stop from the one before. */
export default function Hop({ route, estimate }: Props) {
  return (
    <p className="hop">
      {isRoute(route)
        ? `${duration(route.minutes)} ${DESCRIPTIONS[route.mode]}`
        : `about ${duration(estimate)} to get there (our estimate)`}
    </p>
  );
}
