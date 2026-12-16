/**
 * 経路の線から「歩く人に要るもの」を組む。**ここは純粋関数**（地図に触るのは `mmj-route.js`）。
 *
 * **経路は計算しない。**線は外（API でも、手元で前もって計算したものでも）から来る。
 * ここがやるのは、**渡された線の形を読んで見せ方を決めること**だけ。
 * 「データを持たない。表現を持つ」の範囲に収まる:
 *
 *   - 距離と所要分数（線の長さを測るだけ）
 *   - 曲がり角の「左へ／右へ」（線の折れ角を読むだけ）
 *   - 目印（ベース地図にもう入っているお店から選ぶだけ）
 *   - 出発と到着の印（線の両端）
 *
 * ## なぜ要るのか
 *
 * 2026-11-13、MMJ を使ったホテル検索サイトが「駅からの徒歩経路」を出そうとして、
 * `<mmj-route>` が線を描くだけなので、**案内・分数・目印・両端の印を全部自前で作る**ことになった。
 * 店が約 4,000 あると、案内文を前もって作って保存するのも重い。
 * **線さえ渡せば、ここまで出るようにする。**
 */
/** 渡されなかったときの値 */
export declare const WALK_DEFAULTS: {
    /**
     * 1 分に歩く距離（m）。**不動産の表示の決まり（徒歩 1 分＝80m・端数は切り上げ）と同じ。**
     * 同じ頁に出ている「駅から徒歩◯分」と食い違わないようにする。
     */
    speed: number;
    /** これより浅い折れは案内しない（度）。道なりに歩けば済む */
    minTurn: number;
    /** これより深い折れは「斜め」ではなく、はっきり曲がる（度） */
    sharpTurn: number;
    /**
     * 角の前後をどれだけ離れて見るか（m）。
     * **OSM の道は、角が細かい点の連なりになっていることが多い。**
     * すぐ隣の点だけで向きを測ると、1 つの角が浅い折れ 3 つに割れて、どれも案内されない。
     */
    lookAround: number;
    /** これより近い折れは、同じ 1 つの角として数える（m） */
    mergeWithin: number;
    /** 書いてある案内（`instruction`）からこの距離の内側には、自動の案内を重ねない（m） */
    nearExplicit: number;
    /** 目印にする店は、角からこの距離まで（m） */
    landmarkRadius: number;
    /** 距離は何 m 単位で見せるか */
    roundTo: number;
};
export type LngLat = [number, number];
export type Landmark = {
    name: string;
    kind: string;
    lngLat: LngLat;
};
export type TurnStep = {
    lngLat: LngLat;
    turn: string;
    next: number;
    text: string;
    image: null;
    landmark: string | null;
};
/**
 * 線の座標の並び（壊れた点・二重の点は捨て済み）。**現在地を線へ寄せる `follow.js` も同じ読み方をする**
 * （読み方が 2 つあると、分数と「次の角まで」の距離が食い違う）。
 * @param {any} data GeoJSON
 * @returns {LngLat[][]}
 */
export declare function routeLines(data: any): LngLat[][];
/**
 * 2 点の距離（m）。大圏距離（haversine）。
 * @param {LngLat} a @param {LngLat} b
 */
export declare function distance(a: LngLat, b: LngLat): number;
/**
 * 線の長さ（m）。線が何本あっても足す。**線が無ければ 0。**
 * @param {any} data GeoJSON
 */
export declare function routeLength(data: any): number;
/**
 * 距離と所要分数。**分数は切り上げ、0 分にはしない。**
 * **線が読めなければ両方 0**（呼ぶ側は出さない）。作った「徒歩 1 分・10m」を見せない。
 * @param {any} data GeoJSON
 * @param {number} [speed] 1 分に歩く距離（m）。読めなければ既定
 * @returns {{ meters: number, minutes: number }}
 */
export declare function walkSummary(data: any, speed?: number): {
    meters: number;
    minutes: number;
};
/**
 * 「徒歩 5 分・400m」。1km 以上は km（小数 1 桁）。
 * @param {{ meters: number, minutes: number }} summary
 */
export declare function formatWalk(summary: {
    meters: number;
    minutes: number;
}): string;
/**
 * 線の両端。名前は線の `properties.from` / `to`（無ければ「出発」「到着」）。
 * **線が何本あっても、最初の線の始まりと最後の線の終わり。**
 * @param {any} data GeoJSON
 * @returns {{ start: { lngLat: LngLat, label: string }, end: { lngLat: LngLat, label: string } } | null}
 */
export declare function routeEnds(data: any): {
    start: {
        lngLat: LngLat;
        label: string;
    };
    end: {
        lngLat: LngLat;
        label: string;
    };
} | null;
/**
 * 角のそばの目印を 1 つ選ぶ。**目印になりやすい種類を優先し、同じ種類なら近いほう。**
 * 遠い・名前が無い・知らない種類のものは選ばない（それを頼りに探しても見つからない）。
 * @param {LngLat} corner
 * @param {Landmark[]} candidates
 * @returns {Landmark | null}
 */
export declare function pickLandmark(corner: LngLat, candidates: Landmark[]): Landmark | null;
/**
 * 曲がり角の案内を、線の形から作る。
 *
 * - 30 度より浅い折れは案内しない（道なりに歩けば済む）
 * - 60 度までは「斜め右へ」、それより深ければ「右へ」
 * - 次の角（最後の角なら到着）までの距離を添える
 * - **書いてある案内の近くには重ねない**（置く側が書いたほうを優先する）
 * - 目印の候補を渡せば「ローソンの角を左へ」にする
 *
 * @param {any} data GeoJSON
 * @param {{ landmarks?: Landmark[], stepKey?: string }} [options]
 * @returns {TurnStep[]}
 */
export declare function turnSteps(data: any, options?: {
    landmarks?: Landmark[];
    stepKey?: string;
}): TurnStep[];
