/**
 * 国や地域の上に置く小さなグラフ（`<mmj-chart>`）の判断。DOM は触らない。
 *
 * **数も色も導入する側が渡す。**ここが決めるのは、どこに置くか・どれだけの大きさで描くか・
 * 重なったときにどれを残すか、だけ。
 */
/**
 * カンマで区切った並びを読む。前後の空白と空の項目は捨てる。
 * @param {string | null | undefined} value
 * @returns {string[]}
 */
export declare function parseList(value: string | null | undefined): string[];
/**
 * グラフを置く場所。
 *
 * - 点はその場所
 * - `atKeys`（例 `["LABEL_X", "LABEL_Y"]`）が数として読めれば、形より先にそれを使う。
 *   国の形の重心は海の上や隣の国に落ちることがあるので、**データ側の代表点があればそちらが正しい**
 * - 面は、いちばん大きい面の重心（島の多い国が、小さい島の側へ引っ張られない）
 * - それ以外は置かない（**0,0 の海の上へ出さない**）
 *
 * @param {any} feature
 * @param {string[]} [atKeys]
 * @returns {[number, number] | undefined}
 */
export declare function anchorOf(feature: any, atKeys?: string[]): [number, number] | undefined;
export type ChartValue = {
    key: string;
    label: string;
    color: string;
    value: number | null;
};
export type ChartItem = {
    at: [number, number];
    name: string;
    total: number;
    values: ChartValue[];
};
/**
 * @typedef {{ key: string, label: string, color: string, value: number | null }} ChartValue
 * @typedef {{ at: [number, number], name: string, total: number, values: ChartValue[] }} ChartItem
 */
/**
 * GeoJSON から、描くグラフの並びを組む。
 *
 * - **色は導入する側が渡す。**足りなければ組まない（MMJ が色を作らない）
 * - **数が 1 つも無いもの・場所が無いものは描かない。**0 の棒を描くと「0 人」と読まれる
 * - 一部だけ欠けた値は null のまま持つ
 *
 * @param {any} collection
 * @param {{ keys: string[], colors: string[], labels?: string[], nameKey?: string, atKeys?: string[] }} options
 * @returns {ChartItem[]}
 */
export declare function buildChartItems(collection: any, options: {
    keys: string[];
    colors: string[];
    labels?: string[];
    nameKey?: string;
    atKeys?: string[];
}): ChartItem[];
/**
 * 棒の高さ（px）。**全部のグラフで同じ物差し**（`max`）を使う。
 * 国ごとに伸ばすと、小さい国の棒が大きい国と同じ高さになって、比べられなくなる。
 *
 * - 欠けた値・負の値・物差しが 0 のときは null（描かずに空ける）
 * - 小さくても値があれば 1px は描く（有るのに見えないのは、無いのと区別できない）
 * - 物差しを超えた値は枠の高さで止める
 *
 * @param {(number | null)[]} values
 * @param {number} max
 * @param {number} size
 * @returns {(number | null)[]}
 */
export declare function barHeights(values: (number | null)[], max: number, size: number): (number | null)[];
/**
 * 円グラフの切り方。0〜1 の割合で、12 時から時計回り。
 * 欠けた値・0・負の値は切らない。
 *
 * @param {{ color: string, value: number | null }[]} values
 * @returns {{ color: string, start: number, end: number }[]}
 */
export declare function pieSlices(values: {
    color: string;
    value: number | null;
}[]): {
    color: string;
    start: number;
    end: number;
}[];
/**
 * **大きい順に置き、重なるものは隠す。**引いたときに国のグラフが団子にならないように。
 * 辺が触れているだけなら重なりではない。
 *
 * @param {{ id: string, x: number, y: number, width: number, height: number, priority: number }[]} boxes
 * @param {number} [gap] あいだを空ける幅（px）
 * @returns {Set<string>} 出すものの id
 */
export declare function placeWithoutOverlap(boxes: {
    id: string;
    x: number;
    y: number;
    width: number;
    height: number;
    priority: number;
}[], gap?: number): Set<string>;
/**
 * 読み上げる文。凡例と同じ名前で値を読む（色だけでは、見えない人に伝わらない）。
 * @param {ChartItem} item
 * @param {string} [unit]
 */
export declare function describeItem(item: ChartItem, unit?: string): string;
