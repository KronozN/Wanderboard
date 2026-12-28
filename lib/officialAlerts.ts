import type { Location, Vibe } from "./types";

// Where travellers can check for themselves what we can't check for them.

interface OfficialPages {
  transport?: string;
  parks?: string;
}

/** By state, as destination search names it. */
const AUSTRALIA: Record<string, OfficialPages> = {
  "New South Wales": {
    transport: "https://transportnsw.info/alerts",
    parks: "https://www.nationalparks.nsw.gov.au/alerts/alerts-list",
  },
  Queensland: {
    transport: "https://translink.com.au/service-updates",
    parks: "https://parks.qld.gov.au/park-alerts",
  },
  Victoria: {
    transport: "https://transport.vic.gov.au/disruptions",
    parks: "https://www.parks.vic.gov.au/safety",
  },
};

export function officialPages({ country, label }: Location): OfficialPages {
  if (country !== "Australia") return {};
  const state = label
    .split(",")
    .map((part) => part.trim())
    .find((part) => part in AUSTRALIA);
  return state ? AUSTRALIA[state] : {};
}

/** Closures of parks aren't published in a form we can rely on. */
export const parkAlertsFor = (vibe: Vibe, location: Location) =>
  vibe === "nature" ? officialPages(location).parks : undefined;
