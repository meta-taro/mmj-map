import { describe, expect, it } from "vitest";

import {
  boundsAround,
  findNearby,
  NEARBY_ATTRIBUTION,
  NEARBY_KINDS,
  NEARBY_LIMITS,
  pickName,
  placesFromTile,
  readKinds,
} from "../src/nearby.js";
import { decodeTile } from "../src/mvt.js";

/*
 * 試験用に、店の点だけが入った小さな MVT を組む。**本物の書庫は CI に無い。**
 * 本物（新宿のタイル）で数えた値は docs/elements/README.md に書いた。
 */

/** @param {number} n */
function varint(n) {
  const out = [];
  let v = n;
  while (v > 0x7f) {
    out.push((v & 0x7f) | 0x80);
    v = Math.floor(v / 128);
  }
  out.push(v);
  return out;
}
const zz = (/** @type {number} */ n) => (n << 1) ^ (n >> 31);
const key = (/** @type {number} */ tag, /** @type {number} */ wire) => varint((tag << 3) | wire);
const lenField = (/** @type {number} */ tag, /** @type {number[]} */ body) => [...key(tag, 2), ...varint(body.length), ...body];
const str = (/** @type {string} */ s) => [...new TextEncoder().encode(s)];

/** 並びに無ければ足して、その番号を返す @param {string[]} list @param {string} item */
function index(list, item) {
  if (!list.includes(item)) list.push(item);
  return list.indexOf(item);
}

/**
 * 点だけの層。属性は文字列だけ。
 * @param {string} name
 * @param {{ at: [number, number], props: Record<string, string> }[]} points
 */
function pointLayer(name, points) {
  /** @type {string[]} */ const keys = [];
  /** @type {string[]} */ const values = [];
  const body = [...lenField(1, str(name)), ...key(5, 0), ...varint(4096)];
  for (const { at, props } of points) {
    const tags = Object.entries(props).flatMap(([k, v]) => [index(keys, k), index(values, v)]);
    const geometry = [...varint((1 << 3) | 1), ...varint(zz(at[0])), ...varint(zz(at[1]))];
    body.push(...lenField(2, [...lenField(2, tags.flatMap(varint)), ...key(3, 0), ...varint(1), ...lenField(4, geometry)]));
  }
  for (const k of keys) body.push(...lenField(3, str(k)));
  for (const v of values) body.push(...lenField(4, lenField(1, str(v))));
  return lenField(3, body);
}

/** z15 の新宿あたりのタイル（29099, 12900）。中心はタイルのまん中 */
const TILE = { z: 15, x: 29099, y: 12900 };
const n = 2 ** TILE.z;
const lngOf = (/** @type {number} */ px) => ((TILE.x + px / 4096) / n) * 360 - 180;
const latOf = (/** @type {number} */ py) => {
  const y = (TILE.y + py / 4096) / n;
  return (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;
};
const CENTER = /** @type {[number, number]} */ ([lngOf(2048), latOf(2048)]);

/** タイル 1 枚は約 1km 四方。100 px ≒ 25m */
function shinjuku() {
  return new Uint8Array(
    pointLayer("pois", [
      { at: [2048, 2048], props: { kind: "restaurant", name: "ラーメン一", "name:ja": "ラーメン一", "name:en": "Ramen Ichi" } },
      { at: [2148, 2048], props: { kind: "convenience", name: "ローソン", "name:zh-Hans": "罗森" } },
      { at: [2448, 2048], props: { kind: "pub", name: "Bar Moon" } },
      { at: [2048, 2148], props: { kind: "bank", name: "銀行" } },
      { at: [2348, 2048], props: { kind: "cafe" } },
      // 半径の外（約 500m 先）
      { at: [4000, 2048], props: { kind: "bar", name: "遠いバー" } },
      // のりしろの中（隣のタイルの点）。**隣のタイルが自分で返すので、ここでは数えない**
      { at: [4150, 2048], props: { kind: "bar", name: "隣のバー" } },
    ]),
  );
}

/**
 * 渡したタイルだけを持つ書庫。**聞かれた番号を覚える**（読みすぎていないかを見る）
 * @param {Map<string, Uint8Array>} tiles
 */
function archive(tiles) {
  /** @type {string[]} */
  const asked = [];
  return {
    asked,
    getZxy: async (/** @type {number} */ z, /** @type {number} */ x, /** @type {number} */ y) => {
      asked.push(`${z}/${x}/${y}`);
      const found = tiles.get(`${z}/${x}/${y}`);
      return found ? { data: /** @type {ArrayBuffer} */ (found.buffer) } : undefined;
    },
  };
}

describe("readKinds", () => {
  it("uses the eating and drinking kinds when nothing is given", () => {
    expect(readKinds(null)).toEqual(NEARBY_KINDS);
    expect(readKinds("  ")).toEqual(NEARBY_KINDS);
  });

  it("reads a comma list, trimming and dropping empties and repeats", () => {
    expect(readKinds(" pub, bar ,,pub")).toEqual(["pub", "bar"]);
  });
});

describe("pickName", () => {
  const props = { name: "ローソン", "name:ja": "ローソン新宿店", "name:en": "Lawson", "name:zh-Hans": "罗森" };

  it("uses the Japanese name when no language is set, like the map labels", () => {
    expect(pickName(props, null)).toBe("ローソン新宿店");
  });

  it("uses the name in the page language when the tile has it", () => {
    expect(pickName(props, "en")).toBe("Lawson");
    expect(pickName(props, "zh-Hans")).toBe("罗森");
  });

  it("falls back to the local name when the tile has no name in that language", () => {
    expect(pickName(props, "ko")).toBe("ローソン");
  });

  it("uses the English name for a shop that has only that, rather than showing none", () => {
    expect(pickName({ kind: "restaurant", "name:en": "Kizuna Sushi" }, null)).toBe("Kizuna Sushi");
    expect(pickName({ kind: "restaurant", "name:en": "Kizuna Sushi" }, "zh-Hans")).toBe("Kizuna Sushi");
  });

  it("returns an empty name for a shop with no name at all", () => {
    expect(pickName({ kind: "cafe" }, "en")).toBe("");
  });
});

describe("boundsAround", () => {
  it("makes a box that holds the circle", () => {
    const [west, south, east, north] = boundsAround([139.7, 35.69], 500);
    expect(north - 35.69).toBeCloseTo(500 / 111_195, 4);
    // 経度の 1 度は緯度が高いほど短いので、東西は南北より広い
    expect(east - 139.7).toBeGreaterThan(north - 35.69);
    expect(139.7 - west).toBeCloseTo(east - 139.7, 9);
    expect(35.69 - south).toBeCloseTo(north - 35.69, 9);
  });
});

describe("placesFromTile", () => {
  const layers = decodeTile(shinjuku(), ["pois"]);

  it("keeps only the asked kinds inside the radius, nearest first, with distance", () => {
    const places = placesFromTile(layers, TILE, { center: CENTER, radius: 200, kinds: NEARBY_KINDS, lang: null });
    expect(places.map((p) => p.kind)).toEqual(["restaurant", "convenience", "cafe", "pub"]);
    expect(places[0]?.distance).toBeLessThan(1);
    expect(places[1]?.distance).toBeGreaterThan(15);
    expect(places[1]?.distance).toBeLessThan(35);
  });

  it("names each place in the page language", () => {
    const places = placesFromTile(layers, TILE, { center: CENTER, radius: 200, kinds: NEARBY_KINDS, lang: "en" });
    expect(places.map((p) => p.name)).toEqual(["Ramen Ichi", "ローソン", "", "Bar Moon"]);
  });

  it("does not count points in the margin that belong to the next tile", () => {
    const places = placesFromTile(layers, TILE, { center: CENTER, radius: 5000, kinds: ["bar"], lang: null });
    expect(places.map((p) => p.name)).toEqual(["遠いバー"]);
  });

  it("puts each place where the tile says", () => {
    const [first] = placesFromTile(layers, TILE, { center: CENTER, radius: 200, kinds: ["restaurant"], lang: null });
    expect(first?.lngLat[0]).toBeCloseTo(CENTER[0], 9);
    expect(first?.lngLat[1]).toBeCloseTo(CENTER[1], 9);
  });
});

describe("findNearby", () => {
  it("reads the tiles around the point and returns the places with the attribution", async () => {
    const source = archive(new Map([[`15/${TILE.x}/${TILE.y}`, shinjuku()]]));
    const result = await findNearby({ source, center: CENTER, radius: 200 });
    expect(source.asked).toEqual([`15/${TILE.x}/${TILE.y}`]);
    expect(result.places.map((p) => p.kind)).toEqual(["restaurant", "convenience", "cafe", "pub"]);
    expect(result.attribution).toBe(NEARBY_ATTRIBUTION);
    expect(result).toMatchObject({ tiles: 1, missing: 0 });
  });

  it("reads every tile the circle touches, and counts the ones the archive does not have", async () => {
    const source = archive(new Map([[`15/${TILE.x}/${TILE.y}`, shinjuku()]]));
    const result = await findNearby({ source, center: CENTER, radius: 800 });
    expect(result.tiles).toBe(9);
    expect(result.missing).toBe(8);
    expect(result.places.map((p) => p.name)).toContain("遠いバー");
  });

  it("refuses a radius that is not a positive number, or too large to read at once", async () => {
    const source = archive(new Map());
    await expect(findNearby({ source, center: CENTER, radius: 0 })).rejects.toThrow(/半径/);
    await expect(findNearby({ source, center: CENTER, radius: Number.NaN })).rejects.toThrow(/半径/);
    await expect(findNearby({ source, center: CENTER, radius: NEARBY_LIMITS.maxRadius + 1 })).rejects.toThrow(/半径/);
    expect(source.asked).toEqual([]);
  });

  it("refuses a centre it cannot read, and a source without getZxy", async () => {
    await expect(findNearby({ source: archive(new Map()), center: /** @type {any} */ ([200, 0]), radius: 100 })).rejects.toThrow(/中心/);
    await expect(findNearby({ source: /** @type {any} */ ({}), center: CENTER, radius: 100 })).rejects.toThrow(/getZxy/);
  });
});
