/**
 * 地図の上の点や線を、**キーボードで選ぶための一覧**の決めごと（DOM を触らない）。
 *
 * 点や線は canvas の上の絵なので、Tab では 1 つも届かない。マウスと指でしか開けなかった
 * （1.0 の条件 5）。そこで「いま見えているもの」を名前の一覧にし、Enter で押したときと
 * 同じものを開く。一覧を組むのがここ、画面に出すのが `pick-dom.js`。
 *
 * @typedef {{ type: string, coordinates: any }} Geometry
 * @typedef {{ id?: string | number, geometry: Geometry | null, properties?: any }} Feature
 * @typedef {{ key: string, label: string, lngLat: [number, number], feature: Feature }} PickEntry
 */
export type Geometry = {
    type: string;
    coordinates: any;
};
export type Feature = {
    id?: string | number;
    geometry: Geometry | null;
    properties?: any;
};
export type PickEntry = {
    key: string;
    label: string;
    lngLat: [number, number];
    feature: Feature;
};
/**
 * 一覧に出す数の上限。**繁華街では 500m に 700 軒ある**（`mmj-nearby.js`）。
 * 全部並べると、Tab で目当てまで届かない。近い順に、この数まで
 */
export declare const PICK_LIMIT = 30;
/**
 * 吹き出しを立てる場所。点はその点、線は**地図の真ん中に一番近い頂点**
 * （線の端に立てると、画面の外に出ることがある）。
 *
 * **置けない形は null。**[0, 0] へ置くと、海の上に出て間違いだと気づきにくい。
 *
 * @param {Geometry | null | undefined} geometry
 * @param {[number, number]} center
 * @returns {[number, number] | null}
 */
export declare function anchorOf(geometry: Geometry | null | undefined, center: [number, number]): [number, number] | null;
/**
 * 地図に描かれているものから、選ぶ一覧を作る。**近い順・同じものは 1 回だけ。**
 *
 * - タイルの境目で、1 本の線が何切れにも分かれて返る。**id が同じなら 1 つにまとめる**
 * - id が無いものは、名前と場所でまとめる（同じ名前のコンビニが 2 軒あっても 2 行）
 * - **名前の無いものは出さない。**読み上げても何のことか分からない行になる
 * - 受け取った配列は変えない
 *
 * @param {Feature[]} features
 * @param {{ labelOf: (feature: Feature) => unknown, center: [number, number], limit?: number }} options
 * @returns {PickEntry[]}
 */
export declare function pickEntries(features: Feature[], { labelOf, center, limit }: {
    labelOf: (feature: Feature) => unknown;
    center: [number, number];
    limit?: number;
}): PickEntry[];
/** 一覧の見出し。**何の一覧かを名詞で言う**（「店」「線」） @param {string} noun */
export declare function pickTitle(noun: string): string;
/** 見えている範囲に 1 つも無いとき。**空の箱を出さず、どうすれば出るかを言う** @param {string} noun */
export declare function pickEmptyText(noun: string): string;
