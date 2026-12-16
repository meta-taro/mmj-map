/** 帰属表示。**拾った店を出すなら、画面のどこかに出す**（OpenStreetMap は ODbL） */
export declare const NEARBY_ATTRIBUTION = "\u00A9 OpenStreetMap contributors";
/**
 * 既定で拾う種類。**食べる・飲む・買う**（`kind` はベースタイルの値。OSM の `amenity` / `shop` から来る）。
 * 新宿のタイル 1 枚（z15）で数えると、飲食店 43・コンビニ 12・喫茶 7・軽食 5・パブ 4（2026-12-13）。
 */
export declare const NEARBY_KINDS: readonly string[];
/**
 * `maxRadius`（m）を超える半径は断る。**歩いて行ける範囲の話**で、
 * それより広いとタイルが数十枚になり、頁が重くなる。
 */
export declare const NEARBY_LIMITS: Readonly<{
    maxRadius: 2000;
    zoom: 15;
}>;
export type LngLat = [number, number];
export type Place = {
    name: string;
    kind: string;
    lngLat: LngLat;
    distance: number;
};
/** @typedef {[number, number]} LngLat */
/** @typedef {{ name: string, kind: string, lngLat: LngLat, distance: number }} Place */
/**
 * 属性の「種類の並び」を読む。空なら既定（`NEARBY_KINDS`）。
 * @param {string | null | undefined} value `"pub, bar"`
 * @returns {string[]}
 */
export declare function readKinds(value: string | null | undefined): string[];
/**
 * 店の名前を、頁の言語で選ぶ。**地図のラベルと同じ順**:
 * 言語の指定が無ければ `name:ja` → `name`、あれば `name:{lang}` → `name`。
 * その言語の名前が無い店は、**元の名前（多くは日本語）で出す**（消さない）。
 * 元の名前も無く英語の名前だけある店（歌舞伎町の 500m で 42 軒あった）は、英語で出す。
 *
 * @param {Record<string, unknown>} props
 * @param {string | null} lang
 */
export declare function pickName(props: Record<string, unknown>, lang: string | null): string;
/**
 * 円を囲む四角 `[西, 南, 東, 北]`。**東西は緯度で伸ばす**（経度の 1 度は北ほど短い）。
 * @param {LngLat} center @param {number} radius m
 * @returns {[number, number, number, number]}
 */
export declare function boundsAround(center: LngLat, radius: number): [number, number, number, number];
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
export declare function placesFromTile(layers: import("./mvt.js").TileLayer[], tile: {
    z: number;
    x: number;
    y: number;
}, query: {
    center: LngLat;
    radius: number;
    kinds: readonly string[];
    lang: string | null;
}): Place[];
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
export declare function findNearby(input: {
    source: import("./outline.js").TileSource;
    center: LngLat;
    radius: number;
    kinds?: readonly string[];
    lang?: string | null;
}): Promise<{
    places: Place[];
    attribution: string;
    tiles: number;
    missing: number;
}>;
