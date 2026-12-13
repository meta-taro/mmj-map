/**
 * ある地点の周りの店を、ベース地図のタイルから拾う。地図の部品は使わない。
 *
 * ```js
 * import { PMTiles } from "pmtiles";
 * import { findNearby } from "@mmj-map/elements/nearby";
 *
 * const { places } = await findNearby({
 *   source: new PMTiles("https://example.com/japan.pmtiles"),
 *   center: [139.7016, 35.6951],
 *   radius: 500,
 *   kinds: ["restaurant", "convenience", "pub", "bar"],
 *   lang: "en",
 * });
 * // places: [{ name, kind, lngLat, distance }, …]（近い順）
 * ```
 *
 * ホテルや店の頁に「周りの飲食店・コンビニ」を出したい頁が、
 * **店のデータを別に持ったり、検索の API を立てたりしなくて済むように。**
 *
 * - **新しいデータを持たない。**元は地図と同じ Protomaps のベースタイル（`pois` の層・OpenStreetMap）
 * - **サーバーを立てない。**PMTiles を HTTP Range で読む。地図がもう取ったタイルなら、ブラウザの控えが効く
 * - **営業時間・評価・写真は返さない。**ベースタイルに入っていない
 *
 * タイルは z15 を読む。ベースタイルの店は z15 のタイルにすべて入っている（それより上は z15 を引き伸ばす）。
 */
import { decodeTile } from "./mvt.js";
import { tilesFor, toLngLat } from "./outline.js";
import { distance } from "./walk.js";

/** 帰属表示。**拾った店を出すなら、画面のどこかに出す**（OpenStreetMap は ODbL） */
export const NEARBY_ATTRIBUTION = "© OpenStreetMap contributors";

/**
 * 既定で拾う種類。**食べる・飲む・買う**（`kind` はベースタイルの値。OSM の `amenity` / `shop` から来る）。
 * 新宿のタイル 1 枚（z15）で数えると、飲食店 43・コンビニ 12・喫茶 7・軽食 5・パブ 4（2026-12-13）。
 */
export const NEARBY_KINDS = Object.freeze(["restaurant", "fast_food", "cafe", "convenience", "pub", "bar"]);

/**
 * `maxRadius`（m）を超える半径は断る。**歩いて行ける範囲の話**で、
 * それより広いとタイルが数十枚になり、頁が重くなる。
 */
export const NEARBY_LIMITS = Object.freeze({ maxRadius: 2000, zoom: 15 });

/** 地球の半径（m・平均）。`walk.js` と同じ値 */
const EARTH_RADIUS = 6_371_008.8;
const RAD = Math.PI / 180;

/** @typedef {[number, number]} LngLat */
/** @typedef {{ name: string, kind: string, lngLat: LngLat, distance: number }} Place */

/**
 * 属性の「種類の並び」を読む。空なら既定（`NEARBY_KINDS`）。
 * @param {string | null | undefined} value `"pub, bar"`
 * @returns {string[]}
 */
export function readKinds(value) {
  if (typeof value !== "string" || value.trim() === "") return [...NEARBY_KINDS];
  const kinds = value
    .split(",")
    .map((kind) => kind.trim())
    .filter((kind) => kind !== "");
  return [...new Set(kinds)];
}

/**
 * 店の名前を、頁の言語で選ぶ。**地図のラベルと同じ順**:
 * 言語の指定が無ければ `name:ja` → `name`、あれば `name:{lang}` → `name`。
 * その言語の名前が無い店は、**元の名前（多くは日本語）で出す**（消さない）。
 * 元の名前も無く英語の名前だけある店（歌舞伎町の 500m で 42 軒あった）は、英語で出す。
 *
 * @param {Record<string, unknown>} props
 * @param {string | null} lang
 */
export function pickName(props, lang) {
  for (const key of [`name:${lang ?? "ja"}`, "name", "name:ja", "name:en"]) {
    const value = props[key];
    if (typeof value === "string" && value !== "") return value;
  }
  return "";
}

/**
 * 円を囲む四角 `[西, 南, 東, 北]`。**東西は緯度で伸ばす**（経度の 1 度は北ほど短い）。
 * @param {LngLat} center @param {number} radius m
 * @returns {[number, number, number, number]}
 */
export function boundsAround(center, radius) {
  const dLat = radius / (EARTH_RADIUS * RAD);
  const dLng = dLat / Math.cos(center[1] * RAD);
  return [center[0] - dLng, center[1] - dLat, center[0] + dLng, center[1] + dLat];
}

/**
 * タイル 1 枚から、円の中の店を拾う（近い順）。
 *
 * **のりしろの点は数えない。**タイルは縁の外にも隣の点を少し持っていて、
 * それも数えると同じ店が 2 回出る。隣のタイルが自分の点として返す。
 *
 * @param {import("./mvt.js").TileLayer[]} layers
 * @param {{ z: number, x: number, y: number }} tile
 * @param {{ center: LngLat, radius: number, kinds: readonly string[], lang: string | null }} query
 * @returns {Place[]}
 */
export function placesFromTile(layers, tile, query) {
  /** @type {Place[]} */
  const places = [];
  for (const layer of layers) {
    if (layer.name !== "pois") continue;
    const lngLat = toLngLat(tile, layer.extent);
    for (const feature of layer.features) {
      if (feature.type !== 1) continue;
      const kind = String(feature.properties.kind ?? "");
      if (!query.kinds.includes(kind)) continue;
      for (const [px = -1, py = -1] of feature.geometry.flat()) {
        if (px < 0 || py < 0 || px >= layer.extent || py >= layer.extent) continue;
        const at = lngLat([px, py]);
        const meters = distance(query.center, at);
        if (meters > query.radius) continue;
        places.push({ name: pickName(feature.properties, query.lang), kind, lngLat: at, distance: meters });
      }
    }
  }
  return places.sort((a, b) => a.distance - b.distance);
}

/** @param {unknown} center @returns {center is LngLat} */
function isLngLat(center) {
  if (!Array.isArray(center) || center.length !== 2 || !center.every(Number.isFinite)) return false;
  const [lng, lat] = center;
  return lng >= -180 && lng <= 180 && lat >= -85 && lat <= 85;
}

/**
 * 地点の周りの店を拾う。**近い順**に返す。
 *
 * @param {{
 *   source: import("./outline.js").TileSource,
 *   center: LngLat,
 *   radius: number,
 *   kinds?: readonly string[],
 *   lang?: string | null,
 * }} input `source` は `pmtiles` の `PMTiles`。`radius` は m（`NEARBY_LIMITS.maxRadius` まで）
 * @returns {Promise<{ places: Place[], attribution: string, tiles: number, missing: number }>}
 *   `missing` は書庫に無かったタイルの数（**地図の外を聞いたとき、0 件と区別できるように**）
 */
export async function findNearby(input) {
  const { source, center, radius } = input;
  if (!isLngLat(center)) throw new Error(`中心は [経度, 緯度] で渡してください: ${JSON.stringify(center)}`);
  if (!Number.isFinite(radius) || radius <= 0 || radius > NEARBY_LIMITS.maxRadius) {
    throw new Error(`半径は 0 より大きく ${NEARBY_LIMITS.maxRadius}m 以下で渡してください: ${radius}`);
  }
  if (typeof source?.getZxy !== "function") throw new Error("source には getZxy を持つもの（pmtiles の PMTiles）を渡してください");

  const query = { center, radius, kinds: input.kinds ?? NEARBY_KINDS, lang: input.lang ?? null };
  const tiles = tilesFor(boundsAround(center, radius), NEARBY_LIMITS.zoom);
  const results = await Promise.all(tiles.map(async (tile) => ({ tile, found: await source.getZxy(tile.z, tile.x, tile.y) })));

  /** @type {Place[]} */
  const places = [];
  let missing = 0;
  for (const { tile, found } of results) {
    if (found === undefined || found === null || !found.data) {
      missing += 1;
      continue;
    }
    places.push(...placesFromTile(decodeTile(new Uint8Array(found.data), ["pois"]), tile, query));
  }
  places.sort((a, b) => a.distance - b.distance);
  return { places, attribution: NEARBY_ATTRIBUTION, tiles: tiles.length, missing };
}
