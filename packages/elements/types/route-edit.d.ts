export type LngLat = [number, number];
export type EditStep = {
    lngLat: LngLat;
    instruction: string;
    image: string;
    bearing: string;
    targetWidth: string;
};
export type EditRoute = {
    line: LngLat[];
    steps: EditStep[];
    from: string;
    to: string;
};
export type IssueKind = "line" | "words" | "image" | "bearing" | "width";
/**
 * @param {{ from?: string, to?: string }} [names] 出発・到着の名札（`<mmj-route ends>` が出す）
 * @returns {EditRoute}
 */
export declare function emptyRoute(names?: {
    from?: string;
    to?: string;
}): EditRoute;
/** 線の終わりに点を足す @param {EditRoute} route @param {LngLat} lngLat @returns {EditRoute} */
export declare function addVertex(route: EditRoute, lngLat: LngLat): EditRoute;
/** @param {EditRoute} route @param {number} index @param {LngLat} lngLat @returns {EditRoute} */
export declare function moveVertex(route: EditRoute, index: number, lngLat: LngLat): EditRoute;
/** @param {EditRoute} route @param {number} index @returns {EditRoute} */
export declare function removeVertex(route: EditRoute, index: number): EditRoute;
/** 案内の点を足す。ひとことと写真は空で始める @param {EditRoute} route @param {LngLat} lngLat @returns {EditRoute} */
export declare function addStep(route: EditRoute, lngLat: LngLat): EditRoute;
/** @param {EditRoute} route @param {number} index @param {LngLat} lngLat @returns {EditRoute} */
export declare function moveStep(route: EditRoute, index: number, lngLat: LngLat): EditRoute;
/**
 * ひとこと・写真・撮った向き・看板の幅を書き換える。**渡したものだけ**変える（1 つだけ打ち直せるように）。
 * @param {EditRoute} route @param {number} index
 * @param {{ instruction?: string, image?: string, bearing?: string, targetWidth?: string }} change
 * @returns {EditRoute}
 */
export declare function updateStep(route: EditRoute, index: number, change: {
    instruction?: string;
    image?: string;
    bearing?: string;
    targetWidth?: string;
}): EditRoute;
/** @param {EditRoute} route @param {number} index @returns {EditRoute} */
export declare function removeStep(route: EditRoute, index: number): EditRoute;
/**
 * `<mmj-route>` が読む GeoJSON にする。
 *
 * - **線は点が 2 つ以上のときだけ**入れる（1 点の線は描けず、`<mmj-route>` が断る）
 * - `from` / `to` と写真は、**空なら書かない**（空の名札を出させない）
 * - ひとことは空でも書く（あとで埋める場所が分かるように）。地図には出ない（`editIssues` が言う）
 *
 * @param {EditRoute} route
 * @param {string} [stepKey] ひとことを書く属性名（`<mmj-route step-key>` と揃える）
 */
export declare function toGeoJSON(route: EditRoute, stepKey?: string): {
    type: string;
    features: any[];
};
/**
 * 保存してある経路を読み直す。**文字（属性・入力欄）でも、読んだ GeoJSON でも受ける。**
 *
 * - 線は**最初の 1 本だけ**（編集できるのは 1 本。2 本目を黙って繋がない）
 * - 点は、ひとことが無くても読む（写真だけ置いた点を落とさない）
 * - **読めなければ空から始める。**投げない——管理画面が丸ごと止まる
 *
 * @param {unknown} input
 * @param {string} [stepKey]
 * @returns {EditRoute}
 */
export declare function fromGeoJSON(input: unknown, stepKey?: string): EditRoute;
/**
 * 撮った向き（度）。**北が 0・東が 90、時計回り**（`walk.js` の方位と同じ）。360 は 0 に畳む。
 * @param {string} value @returns {number | null} 空・読めない・範囲外は null
 */
export declare function readBearing(value: string): number | null;
/**
 * 看板の実際の幅（m）。カメラで見つけた看板の大きさから、離れている距離を出すのに使う。
 * @param {string} value @returns {number | null} 空・読めない・0 以下は null
 */
export declare function readWidth(value: string): number | null;
/**
 * **保存する前に、地図に出ないものを言う。**部品は黙って直さない（人が書いたものを消さない）。
 * 管理画面は、これを保存ボタンのそばに出せばよい。
 *
 * @param {EditRoute} route
 * @returns {{ kind: IssueKind, message: string, count?: number }[]}
 */
export declare function editIssues(route: EditRoute): {
    kind: IssueKind;
    message: string;
    count?: number;
}[];
