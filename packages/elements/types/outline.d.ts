/** 帰属表示。**取り出した形を使うなら、図のどこかに出す**（OpenStreetMap は ODbL） */
export declare const OUTLINE_ATTRIBUTION = "\u00A9 OpenStreetMap contributors";
/**
 * 1 回で読むタイルの上限。**超えたら読まずに断る**——ズームを上げすぎた日本全体は
 * 数千枚になり、ブラウザが固まる（ズームを下げてもらう）。
 */
export declare const OUTLINE_LIMITS: {
    maxTiles: number;
    maxZoom: number;
};
export type BBox = [number, number, number, number];
export type TileSource = {
    getZxy(z: number, x: number, y: number): Promise<{
        data: ArrayBuffer;
    } | undefined>;
};
/**
 * 範囲を覆うタイルの番号。**南北の端（±85°）は切る**（メルカトルの外）。
 * @param {BBox} bbox
 * @param {number} zoom
 * @returns {{ z: number, x: number, y: number }[]}
 */
export declare function tilesFor(bbox: BBox, zoom: number): {
    z: number;
    x: number;
    y: number;
}[];
/**
 * タイルの中の座標を経度緯度にする。
 * @param {{ z: number, x: number, y: number }} tile
 * @param {number} extent
 * @returns {(point: number[]) => [number, number]}
 */
export declare function toLngLat(tile: {
    z: number;
    x: number;
    y: number;
}, extent: number): (point: number[]) => [number, number];
/**
 * 線（または閉じた環）を、タイルの中の部分だけの線の並びにする。
 * **縁に沿った部分は捨てる。**つながっている所は 1 本のまま。
 *
 * @param {number[][]} line タイルの中の座標
 * @param {number} extent
 * @param {boolean} closed 環なら最後の点から最初の点へも結ぶ
 * @returns {number[][][]}
 */
export declare function clipToTile(line: number[][], extent: number, closed: boolean): number[][][];
/**
 * タイル 1 枚から、陸・海岸線・境界を取り出す。
 * @param {import("./mvt.js").TileLayer[]} layers
 * @param {{ z: number, x: number, y: number }} tile
 * @param {readonly string[]} boundaryKinds
 * @returns {any[]}
 */
export declare function outlineFromTile(layers: import("./mvt.js").TileLayer[], tile: {
    z: number;
    x: number;
    y: number;
}, boundaryKinds: readonly string[]): any[];
/**
 * 範囲の海岸線と境界を取り出す。
 *
 * @param {{
 *   source: TileSource,
 *   bbox: BBox,
 *   zoom: number,
 *   boundaries?: readonly string[],
 * }} input `boundaries` は境界の種類（既定 `country`・`region`。`county` で市区町村）
 * @returns {Promise<{ type: "FeatureCollection", features: any[], attribution: string,
 *   zoom: number, tiles: number, missing: number }>} `missing` は書庫に無かったタイルの数
 */
export declare function extractOutline(input: {
    source: TileSource;
    bbox: BBox;
    zoom: number;
    boundaries?: readonly string[];
}): Promise<{
    type: "FeatureCollection";
    features: any[];
    attribution: string;
    zoom: number;
    tiles: number;
    missing: number;
}>;
/**
 * 範囲を、縦横の比を崩さずに描く高さ（px）。
 * @param {BBox} bbox
 * @param {number} width
 * @param {"mercator" | "equirectangular"} [projection]
 */
export declare function svgHeight(bbox: BBox, width: number, projection?: "mercator" | "equirectangular"): number;
/**
 * GeoJSON を SVG の `d` 文字列にする。範囲の北西の角が `(0, 0)`、南東の角が `(width, height)`。
 *
 * - 線は `M … L …`、面の環は `M … Z`。**面は `fill-rule="nonzero"`（SVG の既定）で塗る**——
 *   隣のタイルと重なった所は `evenodd` だと抜ける
 * - 座標は `precision` 桁に丸め、丸めて同じになった点は捨てる（文字を減らす）
 *
 * @param {readonly any[] | { features: readonly any[] }} input Feature の並びか FeatureCollection
 * @param {{ bbox: BBox, width: number, height: number, projection?: "mercator" | "equirectangular", precision?: number }} view
 * @returns {string}
 */
export declare function toSvgPath(input: readonly any[] | {
    features: readonly any[];
}, view: {
    bbox: BBox;
    width: number;
    height: number;
    projection?: "mercator" | "equirectangular";
    precision?: number;
}): string;
