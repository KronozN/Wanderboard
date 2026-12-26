import { describe, expect, it } from "vitest";
import {
  applyProposal,
  findAffected,
  propose,
  restoreVersion,
} from "@/lib/engine/adapt";
import { buildDays, festivalOn } from "@/lib/engine/build";
import { dayIssues, newEntry, reflow } from "@/lib/engine/schedule";
import { isOpen, lastDayOf, nextOpening, tripLength } from "@/lib/engine/time";
import { parseQuery } from "@/lib/parseQuery";
import { exposureOf, toHours } from "@/lib/providers/google";
import type { Forecast, Place, Trip } from "@/lib/types";

const DATE = "2027-03-01"; // a Monday
const daily = (o: number, c: number) =>
  Array.from({ length: 7 }, (_, d): [number, number] => [
    d * 1440 + o * 60,
    d * 1440 + c * 60,
  ]);
const place = (id: string, x: Partial<Place> = {}): Place => ({
  id,
  name: id,
  vibe: "culture",
  rating: 4.5,
  reviews: 1000,
  ratingSource: "stars",
  blurb: "",
  lat: -33.87,
  lng: 151.2,
  exposure: "indoor",
  visitMins: 60,
  priceLevel: 1,
  hours: daily(8, 22),
  wheelchair: true,
  fetchedAt: "2027-01-01T00:00:00Z",
  ...x,
});
const trip = (ps: Place[], x: Partial<Trip> = {}): Trip => ({
  id: "t",
  name: "T",
  location: {
    id: "l",
    label: "Sydney",
    lat: -33.87,
    lng: 151.2,
    country: "Australia",
  },
  radius: 15,
  style: "comfort",
  pace: "balanced",
  vibes: [],
  wheelchair: false,
  travellers: 1,
  rev: 3,
  updatedAt: "",
  history: [],
  days: [
    { date: DATE, festivals: [], entries: reflow(ps.map(newEntry), DATE) },
  ],
  ...x,
});
const weather = (w = {}): Forecast => ({
  source: "test",
  fetchedAt: "",
  days: {
    [DATE]: Array.from({ length: 24 }, (_, h) => ({
      h,
      prob: 90,
      mm: 2,
      code: 61,
      gust: 20,
      ...w,
    })),
  },
});
const park = place("park", { vibe: "nature", exposure: "outdoor" });
const run = (t: Trip, c: Place[], f: Forecast | null = weather()) =>
  propose(t, findAffected(t, f, DATE), c, ["test"]);

describe("trip dates", () => {
  it("counts both the first and last day, across months and years", () => {
    expect(tripLength("2027-03-01", "2027-03-01")).toBe(1);
    expect(tripLength("2026-12-30", "2027-01-02")).toBe(4);
    expect(lastDayOf("2026-12-30", 4)).toBe("2027-01-02");
  });
  it("has no answer while a date is missing", () => {
    expect(tripLength("2027-03-01", "")).toBeNaN();
    expect(lastDayOf("", 3)).toBe("");
  });
});

describe("opening hours", () => {
  it("handles closed days, past-midnight closing and unknown hours", () => {
    const tueOnly = place("a", { hours: [[2 * 1440 + 600, 2 * 1440 + 1020]] });
    expect(isOpen(tueOnly, DATE, 660, 720)).toBe(false);
    expect(nextOpening(tueOnly, DATE, 540, 60)).toBeNull();
    const satBar = place("b", {
      hours: toHours([
        { open: { day: 6, hour: 18 }, close: { day: 0, hour: 2 } },
      ]),
    });
    expect(isOpen(satBar, "2027-03-06", 1380, 1500)).toBe(true);
    expect(isOpen(satBar, "2027-03-07", 0, 60)).toBe(true);
    expect(
      isOpen(place("c", { hours: undefined }), DATE, 600, 660),
    ).toBeUndefined();
    expect(
      isOpen(
        place("d", { hours: toHours([{ open: { day: 0, hour: 0 } }]) }),
        "2027-03-06",
        1400,
        1500,
      ),
    ).toBe(true);
  });
});

describe("scheduling", () => {
  it("keeps locked times and reports clashes", () => {
    const es = trip([place("a", { visitMins: 180 }), place("b")]).days[0]
      .entries;
    es[1] = { ...es[1], lockedAt: 600 };
    const out = reflow(es, DATE);
    expect(out[1].start).toBe(600);
    expect(dayIssues(out, DATE).map((i) => i.kind)).toContain("overlap");
  });
  it("waits for a place that opens shortly", () =>
    expect(
      reflow([newEntry(place("a", { hours: daily(10, 17) }))], DATE)[0].start,
    ).toBe(600));
  it("builds without duplicates, one meal a day, and honours wheelchair access", () => {
    const ps = Array.from({ length: 40 }, (_, i) =>
      place(`p${i}`, {
        vibe: (["food", "nature", "culture", "city"] as const)[i % 4],
        lng: 151.2 + (i % 7) / 100,
        wheelchair: i % 5 ? true : undefined,
      }),
    );
    const days = buildDays(ps, {
      start: DATE,
      days: 3,
      pace: "balanced",
      vibes: [],
      wheelchair: true,
      festivals: [],
    });
    const ids = days.flatMap((d) => d.entries.map((e) => e.place.id));
    expect(ids).toHaveLength(12);
    expect(new Set(ids).size).toBe(12);
    for (const d of days) {
      expect(d.entries.filter((e) => e.place.vibe === "food")).toHaveLength(1);
      expect(d.entries.every((e) => e.place.wheelchair)).toBe(true);
      expect(dayIssues(d.entries, d.date, true)).toEqual([]);
    }
  });
  it("puts a place on a day it is open", () => {
    const tueOnly = place("tue", {
      hours: [[2 * 1440 + 540, 2 * 1440 + 1200]],
    });
    const days = buildDays([tueOnly, place("x"), place("y"), place("z")], {
      start: DATE,
      days: 2,
      pace: "relaxed",
      vibes: [],
      wheelchair: false,
      festivals: [],
    });
    expect(days[1].entries.map((e) => e.place.id)).toContain("tue");
  });
  it("matches festivals that span New Year", () => {
    const f = {
      name: "",
      venue: "",
      blurb: "",
      from: "12-30",
      to: "01-02",
      recurring: true,
    };
    expect(festivalOn(f, "2027-01-01")).toBe(true);
    expect(festivalOn(f, "2027-02-01")).toBe(false);
  });
});

describe("adaptation", () => {
  it("flags only outdoor stops for rain, and does nothing in dry weather", () => {
    const t = trip([park, place("museum")]);
    expect(
      findAffected(t, weather(), DATE).map((a) => [
        a.entry.place.id,
        a.trigger,
      ]),
    ).toEqual([["park", "rain"]]);
    expect(findAffected(t, weather({ prob: 20 }), DATE)).toEqual([]);
    expect(findAffected(t, null, DATE)).toEqual([]);
  });
  it("flags places of unknown exposure only in severe weather", () => {
    const t = trip([place("tower", { exposure: "unknown" })]);
    expect(findAffected(t, weather(), DATE)).toEqual([]);
    expect(findAffected(t, weather({ gust: 90 }), DATE)[0].trigger).toBe(
      "severe",
    );
  });
  it("rejects candidates that break a hard constraint", () => {
    const bad = [
      place("outdoor", { exposure: "outdoor" }),
      place("shut", { hours: [[0, 60]] }),
      place("no-hours", { hours: undefined }),
      place("far", { lat: -35 }),
      place("closed", { closed: true }),
      place("no-ramp", { wheelchair: undefined }),
      place("dear", { priceLevel: 4 }),
      place("cafe", { vibe: "food" }),
    ];
    const t = trip([park], { wheelchair: true, budget: 80 });
    expect(run(t, bad).changes).toEqual([]);
    expect(
      run(t, [...bad, place("good")]).changes[0].options.map((o) => o.place.id),
    ).toEqual(["good"]);
  });
  it("never proposes changes to locked or booked stops", () => {
    for (const p of [{ lockedAt: 540 }, { booking: "ABC" }]) {
      const t = trip([park]);
      Object.assign(t.days[0].entries[0], p);
      const out = run(t, [place("good")]);
      expect(out.changes).toEqual([]);
      expect(out.unresolved).toHaveLength(1);
    }
  });
  it("proposing leaves the trip untouched; accepting keeps the old version", () => {
    const t = trip([park, place("museum")]),
      before = structuredClone(t);
    const pr = run(t, [place("gallery")]);
    expect(t).toEqual(before);
    const r = applyProposal(t, pr, { [pr.changes[0].id]: "gallery" });
    if (!r.ok) throw new Error(r.error);
    expect(r.trip.days[0].entries.map((e) => e.place.id)).toEqual([
      "gallery",
      "museum",
    ]);
    expect(r.trip.history[0].days).toEqual(before.days);
    const back = restoreVersion(r.trip, 0);
    expect(back.days).toEqual(before.days);
    expect(back.history).toHaveLength(2);
  });
  it("refuses stale proposals, unknown picks and empty approvals", () => {
    const t = trip([park]),
      pr = run(t, [place("gallery")]),
      id = pr.changes[0].id;
    expect(applyProposal({ ...t, rev: 4 }, pr, { [id]: "gallery" }).ok).toBe(
      false,
    );
    expect(applyProposal(t, pr, { [id]: "invented" }).ok).toBe(false);
    expect(applyProposal(t, pr, {}).ok).toBe(false);
  });
  it("offers a replacement for a place reported closed, and applies a subset", () => {
    const t = trip([park, place("m", { exposure: "indoor" })]);
    t.days[0].entries[1].reportedClosed = true;
    const pr = run(t, [
      place("g1"),
      place("g2"),
      place("g3"),
      place("g4"),
      place("g5"),
    ]);
    expect(pr.changes.map((c) => c.trigger)).toEqual(["rain", "closure"]);
    const c = pr.changes[1],
      r = applyProposal(t, pr, { [c.id]: c.options[0].place.id });
    expect(r.ok && r.trip.days[0].entries[0].place.id).toBe("park");
    expect(r.ok && r.trip.days[0].entries[1].reportedClosed).toBeUndefined();
  });
});

describe("inputs", () => {
  it.each([
    ["Weekend in Sydney.", { place: "Sydney", days: 2 }],
    ["Three days exploring Melbourne", { place: "Melbourne", days: 3 }],
    [
      "Nature and food experiences in Tasmania",
      { place: "Tasmania", vibes: ["food", "nature"] },
    ],
    [
      "Cultural attractions in Kathmandu.",
      { place: "Kathmandu", vibes: ["culture"] },
    ],
    [
      "Affordable family activities in Brisbane",
      { place: "Brisbane", style: "budget" },
    ],
    ["Food in Hanoi for two days", { place: "Hanoi", days: 2 }],
    ["Rome in 3 days", { place: "Rome", days: 3 }],
    ["Melbourne for three days", { place: "Melbourne", days: 3 }],
    ["Two weeks in Japan", { place: "Japan", days: 14 }],
    ["Rome for a weekend", { place: "Rome", days: 2 }],
    ["Cheap weekend Lisbon", { place: "Lisbon", days: 2, style: "budget" }],
    ["Food tour of Bangkok", { place: "Bangkok", vibes: ["food"] }],
    [
      "4 days in Sydney for 2 people under $1,500",
      { place: "Sydney", days: 4, travellers: 2, budget: 1500 },
    ],
    [
      "Hobart for a family of four with a $2k budget",
      { place: "Hobart", travellers: 4, budget: 2000, style: undefined },
    ],
    ["Mexico City", { place: "Mexico City", vibes: [] }],
    ["Port Moresby", { place: "Port Moresby" }],
  ])("reads %s", (q, want) => expect(parseQuery(q)).toMatchObject(want));
  it("does not guess exposure for generic types", () => {
    expect(exposureOf("national_park")).toBe("outdoor");
    expect(exposureOf("art_gallery")).toBe("indoor");
    expect(exposureOf("tourist_attraction")).toBe("unknown");
  });
});
