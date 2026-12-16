/**
 * 既定値。**色は提案であって、承認された色ではない**（baseline §11）。
 * `color` は MapLibre の Marker が元から使っている色、`textColor` は
 * `styles/modern-dark.json` に既にある値。**新しい色を足していない。**
 */
export declare const DEFAULTS: {
    color: string;
    textColor: string;
    pointColor: string;
    font: string;
    labelColor: string;
    radius: number;
    maxZoom: number;
};
/**
 * 0 以上の数として読む。読めなければ既定値。
 * **NaN や負の値を MapLibre へ渡さない**（渡すと source が黙って壊れる）。
 * @param {string | null | undefined} value
 * @param {number} fallback
 * @returns {number}
 */
export declare function parseCount(value: string | null | undefined, fallback: number): number;
/**
 * ピンの形。**既定は丸**（いままでの見た目を変えない）。
 * `machibari` は、引くと種別の割合の輪、寄るとまち針の斜め刺し（`machibari.js`）。
 * @param {string | null | undefined} value
 * @returns {"circle" | "machibari"}
 */
export declare function parsePinStyle(value: string | null | undefined): "circle" | "machibari";
/**
 * 選んだ点を描き分ける filter。**`icon-image` は feature-state を読めない**ので、
 * 選んだ点は filter で別の層へ移す（同じ点を 2 本描かない）。
 * @param {string} idKey
 * @param {string | null} id `null` なら誰も選ばれていない
 * @returns {{ points: any[], picked: any[] }}
 */
export declare function pickFilters(idKey: string, id: string | null): {
    points: any[];
    picked: any[];
};
/**
 * `weightKey` を渡すと、**まとまりの数を点の数ではなく件数の合計**にする
 * （店の座標が無く、駅ごとに「店 ◯ 件」を出す使い方）。**丸の形のときだけ**——
 * まち針の輪は種別の割合を点の数で描くので、件数を混ぜると割合と数が食い違う。
 *
 * `src` は URL でも、読み込んだ GeoJSON でもよい（一覧と繋ぐときは、要素の側で読む）。
 *
 * @param {{
 *   id: string,
 *   src: string | object,
 *   radius?: number,
 *   maxZoom?: number,
 *   color?: string,
 *   textColor?: string,
 *   pointColor?: string,
 *   pin?: "circle" | "machibari",
 *   colorKey?: string | null,
 *   colors?: readonly { name: string, color: string }[],
 *   idKey?: string | null,
 *   weightKey?: string | null,
 *   labelColor?: string,
 * }} input
 * @returns {{ sourceId: string, source: any, layers: any[], pin: "circle" | "machibari",
 *   ids: { clusters: string, hit: string | null, points: string, picked: string | null },
 *   colors: { name: string, color: string }[], fallbackColor: string, casing: string,
 *   idKey: string | null, weightKey: string | null, maxZoom: number }}
 */
export declare function buildClusterSpec(input: {
    id: string;
    src: string | object;
    radius?: number;
    maxZoom?: number;
    color?: string;
    textColor?: string;
    pointColor?: string;
    pin?: "circle" | "machibari";
    colorKey?: string | null;
    colors?: readonly {
        name: string;
        color: string;
    }[];
    idKey?: string | null;
    weightKey?: string | null;
    labelColor?: string;
}): {
    sourceId: string;
    source: any;
    layers: any[];
    pin: "circle" | "machibari";
    ids: {
        clusters: string;
        hit: string | null;
        points: string;
        picked: string | null;
    };
    colors: {
        name: string;
        color: string;
    }[];
    fallbackColor: string;
    casing: string;
    idKey: string | null;
    weightKey: string | null;
    maxZoom: number;
};
/**
 * まとまりに足し上げる件数の名前。**利用側の属性と重ならない名前にする**
 * （`weight` のような属性を持つ点があると、ばらの点で取り違える）。
 */
export declare const WEIGHT_PROPERTY = "mmj_weight";
