/** 渡されなかったときの値（m） */
export declare const FOLLOW_DEFAULTS: {
    /** 線からこれより離れたら「経路から離れています」。**誤差の円がこれより大きければ、誤差のほうを使う** */
    offRoute: number;
    /** 到着までこれより近ければ「到着しました」 */
    arrive: number;
    /** 角をこれだけ過ぎるまでは、まだその角を見せる（GPS の前後のずれで、角の手前と先を行き来する） */
    passed: number;
    /** これより近い案内は、同じ 1 つの角として数える（先に渡したほうを残す） */
    sameCorner: number;
    /** これより近い角は「この角で」 */
    atCorner: number;
    /** 距離は何 m 単位で見せるか（`walk.js` と同じ） */
    roundTo: number;
};
export type LngLat = [number, number];
export type Track = {
    points: LngLat[];
    along: number[];
    total: number;
};
export type CornerKind = "start" | "corner" | "end";
export type Corner = {
    at: number;
    text: string;
    image: string | null;
    kind: CornerKind;
};
export type NextCorner = {
    meters: number;
    text: string;
    image: string | null;
    kind: CornerKind;
};
export type FollowState = {
    onRoute: boolean;
    arrived: boolean;
    offset: number;
    remaining: number;
    next: NextCorner | null;
    shown: LngLat;
};
/**
 * @typedef {[number, number]} LngLat
 * @typedef {{ points: LngLat[], along: number[], total: number }} Track
 * @typedef {"start" | "corner" | "end"} CornerKind
 * @typedef {{ at: number, text: string, image: string | null, kind: CornerKind }} Corner
 * @typedef {{ meters: number, text: string, image: string | null, kind: CornerKind }} NextCorner
 *   `kind` は案内の置き場所。出発の点（駅の出口の写真）・途中の角・到着の点（店の入口の写真）
 * @typedef {{
 *   onRoute: boolean, arrived: boolean, offset: number, remaining: number,
 *   next: NextCorner | null, shown: LngLat,
 * }} FollowState
 */
/**
 * 寄せる先の線。**線が何本あっても、渡された順に 1 本へ繋ぐ**（`walk.js` の両端と同じ考え方）。
 * @param {any} data GeoJSON
 * @returns {Track | null} 線が無ければ null
 */
export declare function routeTrack(data: any): Track | null;
/**
 * 点を線の上へ寄せる。**歩く距離では平面とみなして足りる**（辺ごとに、その始まりを原点にした m の平面）。
 * 線の外（出発の手前・到着の先）へは伸ばさない。
 *
 * @param {Track} track @param {LngLat} lngLat
 * @returns {{ lngLat: LngLat, at: number, offset: number }}
 */
export declare function snapToRoute(track: Track, lngLat: LngLat): {
    lngLat: LngLat;
    at: number;
    offset: number;
};
/**
 * 案内（書いたもの・線の形から作ったもの）を、線の上の距離の順に並べる。
 * **同じ角に 2 つ並んだら、先に渡したほうを残す**——呼ぶ側は書いた案内を先に渡す
 * （地図の上でも、書いた案内のそばには自動の案内を重ねない。`walk.js` の `nearExplicit`）。
 *
 * @param {Track} track
 * **線の形から作った角は `kind: "corner"` を付けて渡す。**付けない案内（人が書いた点）は、
 * 両端から 15m の内側なら出発・到着の点として扱う。距離だけで決めると、出発のすぐ先の本物の角が
 * 「出発地点」に化けて、曲がる案内が出ない（2026-12-06 のレビュー）。
 *
 * @param {readonly { lngLat: LngLat, text: string, image: string | null, kind?: CornerKind }[]} steps
 * @returns {Corner[]}
 */
export declare function routeCorners(track: Track, steps: readonly {
    lngLat: LngLat;
    text: string;
    image: string | null;
    kind?: CornerKind;
}[]): Corner[];
/**
 * いまの位置から、画面に出すものを決める。
 *
 * - 線の近くにいれば、**地図に出す点は線の上へ寄せたほう**
 * - 線から離れたら、寄せずに測ったままの点を出す（寄せると、迷っていることが画面から消える）
 * - 「離れた」の線引きは、**誤差の円が大きければ誤差のほう**（測れていない距離で迷子扱いしない）
 *
 * @param {{ track: Track, corners: readonly Corner[], lngLat: LngLat, accuracy?: number }} input
 * @returns {FollowState}
 */
export declare function followState({ track, corners, lngLat, accuracy }: {
    track: Track;
    corners: readonly Corner[];
    lngLat: LngLat;
    accuracy?: number;
}): FollowState;
/**
 * 画面の 1 行目。**角の文（「ローソンの角を左へ」）は別の行に出す**——ここは距離だけ。
 * @param {FollowState} state
 */
export declare function formatFollow(state: FollowState): string;
/**
 * 位置が使えない理由。**黙って失敗させない**（iPhone の Safari は、埋め込みで止められても何も言わない）。
 *
 * - `message` … 歩く人に見せる文
 * - `hint`    … 置いた人（導入先）に向けた直し方。画面ではなくログへ出す
 *
 * @param {{ secure: boolean, hasApi: boolean, inFrame: boolean, policyAllows?: boolean, code?: number }} input
 *   `policyAllows` は Permissions Policy が位置を許しているか（Chrome は分かる・Safari は分からない＝undefined）。
 *   `code` は `GeolocationPositionError.code`（1 断られた・2 測れない・3 時間切れ）
 * @returns {{ message: string, hint: string } | null}
 */
export declare function locateProblem({ secure, hasApi, inFrame, policyAllows, code }: {
    secure: boolean;
    hasApi: boolean;
    inFrame: boolean;
    policyAllows?: boolean;
    code?: number;
}): {
    message: string;
    hint: string;
} | null;
