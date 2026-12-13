import { describe, expect, it } from "vitest";

import { focusLayer, legendFrom, stationsAlong } from "../src/rail-legend.js";

/** 表の形だけを持つ小さな表（本物の表は rail-colors.test.js が見る） */
const LINES = [
  { match: "Osaka Metro御堂筋線", color: "#DB260A", operator: "Osaka Metro" },
  { match: "近畿日本鉄道難波線", color: "#C22047", operator: "近畿日本鉄道" },
  { match: "近畿日本鉄道奈良線", color: "#C22047", operator: "近畿日本鉄道" },
  { match: "1호선", color: "#052F93", key: "name", exact: true, operator: "서울교통공사" },
  { match: "서울 지하철 1호선", color: "#052F93", key: "name", operator: "서울교통공사" },
];

const rail = (/** @type {Record<string, string>} */ props) => ({ properties: { kind: "rail", ...props } });

describe("legendFrom", () => {
  it("lists only the lines of the table that are on the map, once each, in table order", () => {
    const legend = legendFrom(
      [
        rail({ "name:ja": "近畿日本鉄道奈良線" }),
        rail({ "name:ja": "Osaka Metro御堂筋線" }),
        rail({ "name:ja": "Osaka Metro御堂筋線" }),
        rail({ "name:ja": "東海道本線" }),
      ],
      LINES,
    );
    expect(legend.map((entry) => entry.label)).toEqual(["Osaka Metro御堂筋線", "近畿日本鉄道奈良線"]);
    expect(legend[0]).toMatchObject({ color: "#DB260A", operator: "Osaka Metro" });
  });

  it("keeps two lines apart when they share a colour but are different lines (難波線 and 奈良線)", () => {
    const legend = legendFrom([rail({ "name:ja": "近畿日本鉄道難波線" }), rail({ "name:ja": "近畿日本鉄道奈良線" })], LINES);
    expect(legend).toHaveLength(2);
  });

  it("folds two names of the same line into one row (「1호선」 and 「서울 지하철 1호선」)", () => {
    const legend = legendFrom([rail({ name: "1호선" }), rail({ name: "서울 지하철 1호선" })], LINES);
    expect(legend.map((entry) => entry.label)).toEqual(["1호선"]);
    expect(legend[0]?.matches).toEqual(["1호선", "서울 지하철 1호선"]);
  });

  it("returns nothing when no line on the map has a colour", () => {
    expect(legendFrom([rail({ "name:ja": "東海道本線" })], LINES)).toEqual([]);
    expect(legendFrom([], LINES)).toEqual([]);
  });
});

describe("focusLayer", () => {
  it("draws only the chosen line, thicker, in its own colour, above the rail layer", () => {
    const [entry] = legendFrom([rail({ "name:ja": "Osaka Metro御堂筋線" })], LINES);
    const layer = focusLayer(/** @type {any} */ (entry), { source: "protomaps", id: "mmj-rail-focus" });
    expect(layer).toMatchObject({ id: "mmj-rail-focus", type: "line", source: "protomaps", "source-layer": "roads" });
    expect(layer.paint["line-color"]).toBe("#DB260A");
    expect(JSON.stringify(layer.filter)).toContain("Osaka Metro御堂筋線");
    expect(JSON.stringify(layer.filter)).toContain('"rail"');
  });

  it("matches every name of a folded line (both Seoul spellings)", () => {
    const [entry] = legendFrom([rail({ name: "1호선" }), rail({ name: "서울 지하철 1호선" })], LINES);
    const filter = JSON.stringify(focusLayer(/** @type {any} */ (entry), { source: "s" }).filter);
    expect(filter).toContain('"1호선"');
    expect(filter).toContain("서울 지하철 1호선");
  });
});

describe("stationsAlong", () => {
  // 東西にまっすぐの線（約 1.8km）。駅は線の上に 3 つ、離れた所に 1 つ
  const line = [
    [
      [135.49, 34.69],
      [135.51, 34.69],
    ],
  ];
  const stations = [
    { name: "東", lngLat: /** @type {[number, number]} */ ([135.509, 34.6901]) },
    { name: "西", lngLat: /** @type {[number, number]} */ ([135.491, 34.6899]) },
    { name: "中", lngLat: /** @type {[number, number]} */ ([135.5, 34.6902]) },
    { name: "遠い駅", lngLat: /** @type {[number, number]} */ ([135.5, 34.7]) },
  ];

  it("keeps the stations on the line, in order from one end to the other", () => {
    const names = stationsAlong(line, stations).map((station) => station.name);
    // どちらの端から始まるかは決めない（線に向きは無い）
    expect([names.join(), names.toReversed().join()]).toContain("西,中,東");
  });

  it("drops a station that is far from the line (another line's station)", () => {
    expect(stationsAlong(line, stations).map((station) => station.name)).not.toContain("遠い駅");
  });

  it("lists a station once even when the tiles give it twice", () => {
    const twice = [...stations, { name: "中", lngLat: /** @type {[number, number]} */ ([135.5001, 34.6901]) }];
    expect(stationsAlong(line, twice).filter((station) => station.name === "中")).toHaveLength(1);
  });

  it("returns nothing for a line with no points", () => {
    expect(stationsAlong([], stations)).toEqual([]);
  });
});
