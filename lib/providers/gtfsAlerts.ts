import type { AffectedPart, Disruption } from "../disruption";
import { reportProviderFailure } from "../server/report";
import {
  messagesIn,
  numberIn,
  readMessage,
  textIn,
  type Message,
} from "./protobuf";
import { requestBytes } from "./request";
import { networkAt, type TransitNetwork } from "./transitNetworks";
import type { DisruptionsProvider } from "./types";

// Field numbers and effects are from https://gtfs.org/documentation/realtime/proto/
const FEED = { header: 1, entity: 2 };
const HEADER = { timestamp: 3 };
const ENTITY = { id: 1, isDeleted: 2, alert: 5 };
const ALERT = {
  period: 1,
  informed: 5,
  effect: 7,
  url: 8,
  title: 10,
  text: 11,
};
const PERIOD = { start: 1, end: 2 };
const INFORMED = { route: 2, trip: 4, stop: 5 };
const TRANSLATION = { text: 1, language: 2 };
const ADDITIONAL_SERVICE = 5;
const NO_EFFECT = 10;
const ACCESSIBILITY_ISSUE = 11;

const CACHE_SECONDS = 5 * 60;
/** A feed that stopped updating looks just like one without disruptions. */
const MAX_AGE_MINUTES = 60;
const MAX_TITLE = 200;
const MAX_TEXT = 1000;

/** The English text, or the only one there is. */
function translated(alert: Message, field: number): string {
  const [message] = messagesIn(alert, field);
  const texts = message ? messagesIn(message, 1) : [];
  const english = texts.find(
    (item) => textIn(item, TRANSLATION.language) === "en",
  );
  const text = english ?? texts[0];
  return (text && textIn(text, TRANSLATION.text)?.trim()) ?? "";
}

const cut = (text: string, length: number) =>
  text.length > length ? `${text.slice(0, length - 1)}…` : text;

function toIso(seconds: number | undefined): string | undefined {
  const date = new Date((seconds || NaN) * 1000);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

/** null when it is about a single service, or something we can't place. */
function toPart(
  informed: Message,
  { index, lineId = (id) => id }: TransitNetwork,
): AffectedPart | null {
  const routeId = textIn(informed, INFORMED.route);
  const stopId = textIn(informed, INFORMED.stop);
  if (informed.has(INFORMED.trip)) return null;
  const line = routeId ? index.lines[lineId(routeId)] : undefined;
  const position = stopId ? index.stops[stopId] : undefined;
  if ((routeId && !line) || (stopId && !position)) return null;
  return {
    ...(line && { line }),
    ...(position && { stop: { lat: position[0], lng: position[1] } }),
  };
}

function toDisruption(
  entity: Message,
  network: TransitNetwork,
): Disruption | null {
  const [alert] = messagesIn(entity, ENTITY.alert);
  if (!alert || numberIn(entity, ENTITY.isDeleted)) return null;
  const effect = numberIn(alert, ALERT.effect);
  if (effect === ADDITIONAL_SERVICE || effect === NO_EFFECT) return null;

  const affects = messagesIn(alert, ALERT.informed).flatMap(
    (informed) => toPart(informed, network) ?? [],
  );
  const title = translated(alert, ALERT.title);
  if (!affects.length || !title) return null;
  const url = translated(alert, ALERT.url);
  return {
    id: textIn(entity, ENTITY.id) ?? title,
    title: cut(title, MAX_TITLE),
    text: cut(translated(alert, ALERT.text), MAX_TEXT),
    url: /^https?:\/\//.test(url) ? url : undefined,
    periods: messagesIn(alert, ALERT.period).map((period) => ({
      from: toIso(numberIn(period, PERIOD.start)),
      to: toIso(numberIn(period, PERIOD.end)),
    })),
    isAccessOnly: effect === ACCESSIBILITY_ISSUE,
    affects,
  };
}

/** Line ids we don't know mean that the index in data/transit is out of date. */
function reportUnknownLines(entities: Message[], network: TransitNetwork) {
  const { index, name, lineId = (id) => id } = network;
  const ids = entities
    .flatMap((entity) => messagesIn(entity, ENTITY.alert))
    .flatMap((alert) => messagesIn(alert, ALERT.informed))
    .flatMap((informed) => textIn(informed, INFORMED.route) || []);
  const unknown = ids.filter((id) => !index.lines[lineId(id)]);
  if (unknown.length)
    reportProviderFailure(
      `${name} alerts`,
      "unknown lines",
      `${unknown.length} of ${ids.length}, such as ${unknown[0]}. Run pnpm data:transit.`,
    );
}

export function readAlerts(
  bytes: Uint8Array,
  network: TransitNetwork,
  now = Date.now(),
): Disruption[] {
  const feed = readMessage(bytes);
  const [header] = messagesIn(feed, FEED.header);
  const timestamp = header && numberIn(header, HEADER.timestamp);
  if (!timestamp) throw new SyntaxError("The feed has no time");
  if (now - timestamp * 1000 > MAX_AGE_MINUTES * 60_000)
    throw new Error("The feed has stopped updating");
  const entities = messagesIn(feed, FEED.entity);
  reportUnknownLines(entities, network);
  return entities.flatMap((entity) => toDisruption(entity, network) ?? []);
}

async function loadFeed(
  url: string,
  network: TransitNetwork,
): Promise<Disruption[]> {
  const service = `${network.name} alerts`;
  const { body } = await requestBytes(service, url, {
    headers: network.headers?.(),
    next: { revalidate: CACHE_SECONDS },
  });
  try {
    return readAlerts(body, network);
  } catch (error) {
    reportProviderFailure(service, (error as Error).message);
    throw error;
  }
}

export const gtfsAlerts: DisruptionsProvider = {
  name: "GTFS Realtime",
  async near(where) {
    const network = networkAt(where);
    if (!network) return { disruptions: [], sources: [], warnings: [] };

    const feeds = await Promise.allSettled(
      network.feeds.map((url) => loadFeed(url, network)),
    );
    const { covers, credit, url } = network;
    const loaded = feeds.flatMap((feed) =>
      feed.status === "fulfilled" ? [feed.value] : [],
    );
    return {
      disruptions: loaded.flat(),
      sources: loaded.length ? [{ covers, credit, url }] : [],
      warnings:
        loaded.length < feeds.length
          ? [`Some disruptions to ${covers} couldn't be checked.`]
          : [],
    };
  },
};
