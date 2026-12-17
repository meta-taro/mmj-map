import { describe, expect, it } from "vitest";
import { anchorOf, pickEntries, pickEmptyText, pickTitle, PICK_LIMIT } from "../src/pick.js";

/** @param {any} id @param {[number, number]} lngLat @param {unknown} name */
const point = (id, lngLat, name) => ({ id, geometry: { type: "Point", coordinates: lngLat }, properties: { name } });

describe("anchorOf", () => {
  it("returns the coordinates of a point", () => {
    expect(anchorOf({ type: "Point", coordinates: [139.7, 35.6] }, [0, 0])).toEqual([139.7, 35.6]);
  });

  it("returns the vertex of a line nearest to the map centre", () => {
    const line = { type: "LineString", coordinates: [[139.0, 35.0], [139.5, 35.5], [140.0, 36.0]] };
    expect(anchorOf(line, [139.48, 35.52])).toEqual([139.5, 35.5]);
  });

  it("looks through every part of a multi-line", () => {
    const multi = { type: "MultiLineString", coordinates: [[[130, 30], [131, 31]], [[139, 35], [139.6, 35.6]]] };
    expect(anchorOf(multi, [139.61, 35.6])).toEqual([139.6, 35.6]);
  });

  it("returns null for a shape it cannot place, instead of guessing [0, 0]", () => {
    expect(anchorOf({ type: "Polygon", coordinates: [] }, [0, 0])).toBeNull();
    expect(anchorOf(null, [0, 0])).toBeNull();
    expect(anchorOf({ type: "LineString", coordinates: [] }, [0, 0])).toBeNull();
  });
});

const labelOf = (/** @type {any} */ f) => f.properties.name;

describe("pickEntries", () => {
  it("orders entries nearest to the map centre first", () => {
    const features = [point(1, [139.9, 35.9], "far"), point(2, [139.71, 35.61], "near")];
    const entries = pickEntries(features, { labelOf, center: [139.7, 35.6] });
    expect(entries.map((e) => e.label)).toEqual(["near", "far"]);
    expect(entries[0]?.lngLat).toEqual([139.71, 35.61]);
    expect(entries[0]?.feature).toBe(features[1]);
  });

  it("lists a feature once even when the tiles split it into several pieces", () => {
    const pieces = [
      { id: 7, geometry: { type: "LineString", coordinates: [[139, 35], [139.5, 35.5]] }, properties: { name: "A" } },
      { id: 7, geometry: { type: "LineString", coordinates: [[139.5, 35.5], [140, 36]] }, properties: { name: "A" } },
    ];
    expect(pickEntries(pieces, { labelOf, center: [139.5, 35.5] })).toHaveLength(1);
  });

  it("keeps two features that share a name but not an id or a place", () => {
    const features = [point(undefined, [139.7, 35.6], "7-Eleven"), point(undefined, [139.8, 35.7], "7-Eleven")];
    expect(pickEntries(features, { labelOf, center: [139.7, 35.6] })).toHaveLength(2);
  });

  it("leaves out features with no name (an unnamed row cannot be read out)", () => {
    const features = [point(1, [139.7, 35.6], ""), point(2, [139.7, 35.6], "  "), point(3, [139.7, 35.6], "B")];
    expect(pickEntries(features, { labelOf, center: [139.7, 35.6] }).map((e) => e.label)).toEqual(["B"]);
  });

  it("trims labels and turns non-strings into text", () => {
    const features = [point(1, [139.7, 35.6], 42), point(2, [139.7, 35.61], "  C  ")];
    expect(pickEntries(features, { labelOf, center: [139.7, 35.6] }).map((e) => e.label)).toEqual(["42", "C"]);
  });

  it("stops at the limit so a busy street does not become a list of hundreds", () => {
    const many = Array.from({ length: PICK_LIMIT + 5 }, (_, i) => point(i, [139.7 + i / 1000, 35.6], `shop ${i}`));
    expect(pickEntries(many, { labelOf, center: [139.7, 35.6] })).toHaveLength(PICK_LIMIT);
    expect(pickEntries(many, { labelOf, center: [139.7, 35.6], limit: 3 })).toHaveLength(3);
  });

  it("skips features whose shape cannot be placed", () => {
    const features = [{ id: 1, geometry: { type: "Polygon", coordinates: [] }, properties: { name: "X" } }];
    expect(pickEntries(features, { labelOf, center: [0, 0] })).toEqual([]);
  });

  it("does not change the features it was given", () => {
    const features = [point(2, [139.9, 35.9], "far"), point(1, [139.7, 35.6], "near")];
    const before = JSON.stringify(features);
    pickEntries(features, { labelOf, center: [139.7, 35.6] });
    expect(JSON.stringify(features)).toBe(before);
  });
});

describe("words", () => {
  it("names what the list holds", () => {
    expect(pickTitle("店")).toBe("地図の上の店を選ぶ");
  });

  it("says what to do when nothing is in view", () => {
    expect(pickEmptyText("線")).toBe("いま見えている範囲に線はありません。地図を動かすか、近づいてください");
  });
});
