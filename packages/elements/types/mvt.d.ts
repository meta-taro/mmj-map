/**
 * ベクタタイル（MVT）を読む。**ここは純粋関数。**ブラウザでも Node でも同じに動く。
 *
 * 依存を足していない。**形を取り出すためだけに vector-tile / pbf を入れない**
 * （形式は固まっていて、読むだけなら短い）。`tools/tile-inspect/src/mvt.ts` と同じ読み方で、
 * こちらは `Buffer` と `node:zlib` を使わない（PMTiles の `getZxy` は展開済みの中身を返す）。
 *
 * 座標は**タイルの中の整数**（0 〜 `extent`。縁の外の「のりしろ」は負や `extent` 超え）。
 * 経度緯度への変換は呼ぶ側（`outline.js`）。
 */
export type PropertyValue = string | number | boolean;
export type TileFeature = {
    properties: Record<string, PropertyValue>;
    type: number;
    geometry: number[][][];
};
export type TileLayer = {
    name: string;
    extent: number;
    features: TileFeature[];
};
export type Cursor = {
    buf: Uint8Array;
    pos: number;
};
/**
 * タイル 1 枚を読む。**欲しい層だけ組み立てる**（建物や道の層は数が多く、読むだけ無駄）。
 * 空のタイルは空の配列（空は起こりうる状態で、異常ではない）。
 *
 * @param {Uint8Array | ArrayBuffer} raw 展開済みの MVT
 * @param {readonly string[]} [wanted] 層の名前。省くと全部
 * @returns {TileLayer[]}
 */
export declare function decodeTile(raw: Uint8Array | ArrayBuffer, wanted?: readonly string[]): TileLayer[];
