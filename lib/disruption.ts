import type { Coordinates } from "./geo";

/** What an alert is about. Both must match when both are given, and neither means the whole network. */
export interface AffectedPart {
  /** The names a line goes by, such as "T1" and "North Shore Line". */
  line?: string[];
  stop?: Coordinates;
}

export interface Disruption {
  id: string;
  title: string;
  text: string;
  url?: string;
  /** ISO times. A missing end means none was given. Empty when no dates were given at all. */
  periods: { from?: string; to?: string }[];
  /** True for broken lifts and the like, which matter to people who can't use stairs. */
  isAccessOnly: boolean;
  affects: AffectedPart[];
}

export interface DisruptionSource {
  /** What it covers, such as "trains and trams in Melbourne". */
  covers: string;
  /** Required by its licence. */
  credit: string;
  url: string;
}

export interface DisruptionSearch {
  disruptions: Disruption[];
  /** Sources that answered. Without any, nothing was checked. */
  sources: DisruptionSource[];
  warnings: string[];
}

/** One ride on public transport, as Google describes it. Kept in memory only. */
export interface Ride {
  line: string[];
  /** Where the traveller gets on and off. */
  stops: Coordinates[];
}
