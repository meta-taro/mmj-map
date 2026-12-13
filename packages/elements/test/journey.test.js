import { describe, expect, it } from "vitest";

import {
  describeLeg,
  describeTotals,
  JOURNEY_MODES,
  journeyBounds,
  journeyStops,
  journeyTotals,
  legPath,
  parseJourney,
} from "../src/journey.js";

const OSAKA = /** @type {[number, number]} */ ([135.4959, 34.7025]);
const KYOTO = /** @type {[number, number]} */ ([135.7588, 34.9858]);
const ITAMI = /** @type {[number, number]} */ ([135.4416, 34.7899]);
const HANEDA = /** @type {[number, number]} */ ([139.7798, 35.5494]);

/** 見本の行程（値は架空） */
function sample() {
  return {
    title: "大阪から京都へ",
    legs: [
      { mode: "walk", from: { name: "ホテル", lngLat: [135.4985, 34.699] }, to: { name: "大阪", lngLat: OSAKA }, minutes: 8 },
      {
        mode: "train",
        line: "JR 京都線 新快速",
        from: { name: "大阪", lngLat: OSAKA, time: "09:00", platform: "9 番線" },
        to: { name: "京都", lngLat: KYOTO, time: "09:29", platform: "4 番線" },
        board: "前から 4 両目",
        path: [OSAKA, [135.6175, 34.8516], KYOTO],
      },
    ],
  };
}

describe("parseJourney", () => {
  it("keeps the legs it can draw, with their stops, times and notes", () => {
    const { journey, issues } = parseJourney(sample());
    expect(issues).toEqual([]);
    expect(journey.title).toBe("大阪から京都へ");
    expect(journey.legs).toHaveLength(2);
    expect(journey.legs[1]).toMatchObject({ mode: "train", line: "JR 京都線 新快速", board: "前から 4 両目" });
    expect(journey.legs[1]?.from).toMatchObject({ name: "大阪", time: "09:00", platform: "9 番線" });
  });

  it("reports a leg it cannot place and drops only that leg (does not throw)", () => {
    const broken = sample();
    broken.legs.push(/** @type {any} */ ({ mode: "train", from: { name: "どこか" }, to: { name: "京都", lngLat: KYOTO } }));
    const { journey, issues } = parseJourney(broken);
    expect(journey.legs).toHaveLength(2);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatch(/3 番目/);
  });

  it("reads an unknown mode as 'other' rather than refusing it", () => {
    const odd = sample();
    /** @type {any} */ (odd.legs[0]).mode = "segway";
    expect(parseJourney(odd).journey.legs[0]?.mode).toBe("other");
  });

  it("accepts only colours written as #rgb or #rrggbb (a colour is copied from the operator, never guessed)", () => {
    const coloured = sample();
    /** @type {any} */ (coloured.legs[1]).color = "#006FBC";
    /** @type {any} */ (coloured.legs[0]).color = "red; background:url(x)";
    const { journey } = parseJourney(coloured);
    expect(journey.legs[1]?.color).toBe("#006FBC");
    expect(journey.legs[0]?.color).toBeUndefined();
  });

  it("treats something that is not a journey as empty, with an issue", () => {
    const { journey, issues } = parseJourney(null);
    expect(journey.legs).toEqual([]);
    expect(issues).toHaveLength(1);
  });

  it("knows the modes it draws differently", () => {
    expect(JOURNEY_MODES).toEqual(expect.arrayContaining(["walk", "train", "bus", "ropeway", "car", "plane"]));
  });
});

describe("legPath", () => {
  it("uses the path the page gave", () => {
    const { journey } = parseJourney(sample());
    expect(legPath(/** @type {any} */ (journey.legs[1]))).toHaveLength(3);
  });

  it("draws a straight line between the two stops when no path is given", () => {
    const { journey } = parseJourney(sample());
    expect(legPath(/** @type {any} */ (journey.legs[0]))).toEqual([[135.4985, 34.699], OSAKA]);
  });

  it("draws a flight as a curve that bows away from the straight line, from airport to airport", () => {
    const flight = parseJourney({
      legs: [{ mode: "plane", from: { name: "伊丹", lngLat: ITAMI }, to: { name: "羽田", lngLat: HANEDA } }],
    }).journey.legs[0];
    const path = legPath(/** @type {any} */ (flight));
    expect(path.length).toBeGreaterThan(10);
    expect(path[0]).toEqual(ITAMI);
    expect(path.at(-1)).toEqual(HANEDA);
    const middle = /** @type {number[]} */ (path[Math.floor(path.length / 2)]);
    const straight = (ITAMI[1] + HANEDA[1]) / 2;
    expect(Math.abs((middle[1] ?? 0) - straight)).toBeGreaterThan(0.1);
  });
});

describe("journeyTotals", () => {
  it("counts the time from the first departure to the last arrival, and the changes between rides", () => {
    const { journey } = parseJourney(sample());
    // 歩き 8 分（時刻なし）＋ 09:00 → 09:29
    expect(journeyTotals(journey.legs)).toEqual({ minutes: 37, transfers: 0, rides: 1 });
  });

  it("counts a change when two rides follow each other, walking between them or not", () => {
    const legs = parseJourney({
      legs: [
        { mode: "train", from: { name: "A", lngLat: [0, 0], time: "10:00" }, to: { name: "B", lngLat: [0, 0.1], time: "10:20" } },
        { mode: "walk", from: { name: "B", lngLat: [0, 0.1] }, to: { name: "C", lngLat: [0, 0.11] }, minutes: 5 },
        { mode: "bus", from: { name: "C", lngLat: [0, 0.11], time: "10:30" }, to: { name: "D", lngLat: [0, 0.2], time: "10:50" } },
      ],
    }).journey.legs;
    expect(journeyTotals(legs)).toEqual({ minutes: 50, transfers: 1, rides: 2 });
  });

  it("passes over midnight", () => {
    const legs = parseJourney({
      legs: [{ mode: "train", from: { name: "A", lngLat: [0, 0], time: "23:50" }, to: { name: "B", lngLat: [0, 1], time: "00:20" } }],
    }).journey.legs;
    expect(journeyTotals(legs).minutes).toBe(30);
  });
});

describe("journeyBounds", () => {
  it("holds every point of every leg", () => {
    const { journey } = parseJourney(sample());
    const [west, south, east, north] = journeyBounds(journey.legs);
    expect(west).toBeCloseTo(135.4959, 4);
    expect(south).toBeCloseTo(34.699, 4);
    expect(east).toBeCloseTo(135.7588, 4);
    expect(north).toBeCloseTo(34.9858, 4);
  });
});

describe("describeLeg", () => {
  it("names the ride, its time and what to know before boarding, in the page language", () => {
    const { journey } = parseJourney(sample());
    const ride = describeLeg(/** @type {any} */ (journey.legs[1]), "ja");
    expect(ride).toEqual({
      mode: "電車",
      title: "JR 京都線 新快速",
      duration: "29 分",
      details: ["大阪 9 番線から", "前から 4 両目"],
    });
  });

  it("falls back to the mode when there is no line name, and to English for other languages", () => {
    const { journey } = parseJourney(sample());
    expect(describeLeg(/** @type {any} */ (journey.legs[0]), "en")).toMatchObject({ mode: "Walk", title: "Walk", duration: "8 min" });
    expect(describeLeg(/** @type {any} */ (journey.legs[0]), "ko").mode).toBe("Walk");
    expect(describeLeg(/** @type {any} */ (journey.legs[0]), null).mode).toBe("徒歩");
  });

  it("leaves the duration empty when neither times nor minutes are given", () => {
    const leg = parseJourney({ legs: [{ mode: "car", from: { name: "A", lngLat: [0, 0] }, to: { name: "B", lngLat: [0, 1] } }] }).journey.legs[0];
    expect(describeLeg(/** @type {any} */ (leg), "ja").duration).toBe("");
  });
});

describe("describeTotals", () => {
  it("says how long and how many changes", () => {
    expect(describeTotals({ minutes: 95, transfers: 2, rides: 3 }, "ja")).toBe("1 時間 35 分 · 乗り換え 2 回");
    expect(describeTotals({ minutes: 37, transfers: 0, rides: 1 }, "en")).toBe("37 min · no changes");
  });
});

describe("journeyStops", () => {
  it("joins where one leg ends and the next begins, keeping both the arrival and the departure", () => {
    const legs = parseJourney({
      legs: [
        { mode: "walk", from: { name: "ホテル", lngLat: [0, 0] }, to: { name: "大阪", lngLat: [0, 0.01] }, minutes: 8 },
        {
          mode: "train",
          from: { name: "大阪", lngLat: [0, 0.01], time: "09:00", platform: "9 番線" },
          to: { name: "京都", lngLat: [0, 0.3], time: "09:29", platform: "4 番線" },
        },
        { mode: "bus", from: { name: "京都駅前", lngLat: [0, 0.31], time: "09:40", platform: "D2 のりば" }, to: { name: "清水道", lngLat: [0, 0.4], time: "09:55" } },
      ],
    }).journey.legs;
    expect(journeyStops(legs)).toEqual([
      { name: "ホテル", lngLat: [0, 0] },
      // 歩いて着いた駅から、電車が 9 番線を 09:00 に出る。**乗る側の番線を出す**
      { name: "大阪", lngLat: [0, 0.01], depart: "09:00", platform: "9 番線" },
      // 名前が違う（京都 → 京都駅前）ので、別の行のまま
      { name: "京都", lngLat: [0, 0.3], arrive: "09:29", platform: "4 番線" },
      { name: "京都駅前", lngLat: [0, 0.31], depart: "09:40", platform: "D2 のりば" },
      { name: "清水道", lngLat: [0, 0.4], arrive: "09:55" },
    ]);
  });

  it("puts a change at the same station on one row, with the platform to board next", () => {
    const legs = parseJourney({
      legs: [
        { mode: "train", from: { name: "A", lngLat: [0, 0], time: "10:00" }, to: { name: "西宮北口", lngLat: [0, 1], time: "10:13", platform: "3 号線" } },
        { mode: "train", from: { name: "西宮北口", lngLat: [0, 1], time: "10:17", platform: "4 号線" }, to: { name: "B", lngLat: [0, 2], time: "10:27" } },
      ],
    }).journey.legs;
    expect(journeyStops(legs)[1]).toEqual({ name: "西宮北口", lngLat: [0, 1], arrive: "10:13", depart: "10:17", platform: "4 号線" });
  });
});
