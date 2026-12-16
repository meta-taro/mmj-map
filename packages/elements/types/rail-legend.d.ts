export type TableLine = {
    match: string;
    color: string;
    key?: string;
    exact?: boolean;
    operator?: string;
};
export type LegendEntry = {
    label: string;
    color: string;
    operator: string;
    key: string;
    matches: string[];
};
export type Station = {
    name: string;
    lngLat: [number, number];
};
/**
 * 地図に出ている線から、凡例の行を作る。**並びは表の順**（同じ会社が並ぶ）。
 *
 * 同じ色で、名前が片方を含むもの（「1호선」と「서울 지하철 1호선」）は 1 行にまとめる。
 * **色が同じでも名前が別なら分ける**（近鉄の難波線と奈良線は同じ色の別の線）。
 *
 * @param {readonly { properties?: Record<string, unknown> }[]} features `rail` の線（`querySourceFeatures` の返り）
 * @param {readonly TableLine[]} [lines]
 * @returns {LegendEntry[]}
 */
export declare function legendFrom(features: readonly {
    properties?: Record<string, unknown>;
}[], lines?: readonly TableLine[]): LegendEntry[];
/**
 * 押した線だけを太く描く層。**`rail` の層の上に足す**（元の層は変えない）。
 *
 * @param {LegendEntry} entry
 * @param {{ source: string, id?: string, width?: number }} options `source` は `rail` の層と同じ source
 */
export declare function focusLayer(entry: LegendEntry, { source, id, width }: {
    source: string;
    id?: string;
    width?: number;
}): {
    id: string;
    type: string;
    source: string;
    "source-layer": string;
    filter: (string | (string | (string | (string | string[])[])[])[])[];
    layout: {
        "line-cap": string;
        "line-join": string;
    };
    paint: {
        "line-color": string;
        "line-width": number;
    };
};
/**
 * 線の近くにある駅を、**端から順に**並べる。
 *
 * タイルの線はタイルごとに切れて届き、向きも揃っていないので、線をつないで測らない。
 * **中心から一番遠い駅を端とみなし、そこから近い駅へ順にたどる。**
 * 環状線は、どこかの駅から一周する順になる。
 *
 * @param {readonly number[][][]} parts 線の座標（`LineString` の座標の並び）
 * @param {readonly Station[]} stations
 * @returns {Station[]}
 */
export declare function stationsAlong(parts: readonly number[][][], stations: readonly Station[]): Station[];
