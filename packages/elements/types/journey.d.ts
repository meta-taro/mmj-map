/**
 * 行程（どこからどこへ、何に乗って、何時に）を読む。**DOM を触らない。**
 *
 * **中身は MMJ が持たない。**時刻・番線・号車・運賃は、使う側が用意して渡す。
 * MMJ は「渡された行程をどう見せるか」だけを持つ（`mmj-journey.js` が描く）。
 *
 * ```json
 * { "title": "大阪から京都へ",
 *   "legs": [
 *     { "mode": "train", "line": "JR 京都線 新快速", "color": "#0072BC",
 *       "from": { "name": "大阪", "lngLat": [135.4959, 34.7025], "time": "09:00", "platform": "9 番線" },
 *       "to":   { "name": "京都", "lngLat": [135.7588, 34.9858], "time": "09:29" },
 *       "board": "前から 4 両目", "note": "…", "path": [[…], […]] } ] }
 * ```
 */
/** 描き分ける乗り物。**知らない値は `other`**（断らない。線は描く） */
export declare const JOURNEY_MODES: readonly string[];
export type Stop = {
    name: string;
    lngLat: [number, number];
    time?: string;
    platform?: string;
};
export type Leg = {
    mode: string;
    from: Stop;
    to: Stop;
    line?: string;
    color?: string;
    operator?: string;
    board?: string;
    note?: string;
    minutes?: number;
    path?: [number, number][];
};
export type Journey = {
    title: string;
    legs: Leg[];
};
/**
 * 渡された行程を読む。**読めなかった区間は `issues` で知らせ、その区間だけ落とす。**
 * @param {unknown} raw
 * @returns {{ journey: Journey, issues: string[] }}
 */
export declare function parseJourney(raw: unknown): {
    journey: Journey;
    issues: string[];
};
/**
 * 区間の線。渡された `path` があればそれ、無ければ 2 点の直線。
 * **飛行機は弧にする**（直線だと地上の線と見分けにくい）。
 * @param {Leg} item
 * @returns {[number, number][]}
 */
export declare function legPath(item: Leg): [number, number][];
/**
 * 区間の所要（分）。時刻が両方あれば差、無ければ `minutes`。
 * @param {Leg} item
 * @returns {number | undefined}
 */
export declare function legMinutes(item: Leg): number | undefined;
/**
 * 全体の所要と乗り換えの数。
 *
 * **時刻のある区間は、最初の出発から最後の到着まで**を数える（待ち時間も入る）。
 * その外側にある時刻の無い区間（最初の歩きなど）は `minutes` を足す。
 *
 * @param {readonly Leg[]} legs
 * @returns {{ minutes: number, transfers: number, rides: number }}
 */
export declare function journeyTotals(legs: readonly Leg[]): {
    minutes: number;
    transfers: number;
    rides: number;
};
/**
 * すべての区間が入る範囲 `[west, south, east, north]`。
 * @param {readonly Leg[]} legs
 * @returns {[number, number, number, number]}
 */
export declare function journeyBounds(legs: readonly Leg[]): [number, number, number, number];
/**
 * 区間を画面の言葉にする。**見出し・所要・乗る前に知っておくこと**の 3 つ。
 * @param {Leg} item
 * @param {string | null | undefined} lang `<mmj-map lang>`（無ければ日本語）
 * @returns {{ mode: string, title: string, duration: string, details: string[] }}
 */
export declare function describeLeg(item: Leg, lang: string | null | undefined): {
    mode: string;
    title: string;
    duration: string;
    details: string[];
};
/**
 * 全体の 1 行（「1 時間 35 分 · 乗り換え 2 回」）。
 * @param {{ minutes: number, transfers: number, rides?: number }} totals
 * @param {string | null | undefined} lang
 */
export declare function describeTotals(totals: {
    minutes: number;
    transfers: number;
    rides?: number;
}, lang: string | null | undefined): string;
export type StopRow = {
    name: string;
    lngLat: [number, number];
    arrive?: string;
    depart?: string;
    platform?: string;
};
export type JourneyRow = {
    stop: StopRow;
} | {
    leg: number;
};
/**
 * @typedef {{ name: string, lngLat: [number, number], arrive?: string, depart?: string, platform?: string }} StopRow
 * @typedef {{ stop: StopRow } | { leg: number }} JourneyRow
 */
/**
 * 並びの行（駅 → 区間 → 駅 → …）。**区間の終わりと次の始まりが同じ名前なら 1 行にまとめる。**
 *
 * まとめた行には、着いた時刻（`arrive`）と次に出る時刻（`depart`）の両方を持たせ、
 * 番線は**次に乗る側**を出す（乗り換えで知りたいのは、これから行くホーム）。
 * 名前が違えば（京都 → 京都駅前）、歩く区間が無くても 2 行に分ける。
 *
 * @param {readonly Leg[]} legs
 * @returns {JourneyRow[]}
 */
export declare function journeyRows(legs: readonly Leg[]): JourneyRow[];
/**
 * 並びの駅だけ。
 * @param {readonly Leg[]} legs
 * @returns {StopRow[]}
 */
export declare function journeyStops(legs: readonly Leg[]): StopRow[];
