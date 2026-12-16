/**
 * 「ここから半径◯ m」を描くための組み立て。**ここは純粋関数。**
 *
 * **外部サービスもデータも要らない。**地球を球として扱う幾何だけで出る。
 * 経路探索ではないので、`PRD.md` §2 にも触れない。
 *
 * ## 画面上の円を使わない理由
 *
 * MapLibre の `circle-radius` は**画面のピクセル**で、倍率を変えても大きさが変わらない。
 * **拡大すると実際の範囲より小さく、縮小すると大きく見える**——「半径 800 m」と
 * 書いてあるのに 800 m を指していない図になる。
 *
 * だから**地表の点を並べた多角形**にする。**倍率を変えても同じ場所を囲む。**
 *
 * ## 緯度で形が変わるのが正しい
 *
 * メルカトルの地図では、**同じ半径でも緯度が高いほど画面上は縦長に見える**。
 * それは歪みではなく、**地図の側の都合**。ここでは地表の距離で点を置く。
 */
export declare const CIRCLE_DEFAULTS: {
    steps: number;
    /** 面の濃さ。**下の地図が読めないと、どこの話か分からない** */
    fillOpacity: number;
    lineWidth: number;
    /** ぼかすときに重ねる輪の数。**少ないと段が見え、多いと面の数だけ重くなる** */
    blurRings: number;
    /**
     * ぼかした円の中心の濃さ。**縁の線が無いぶん、素の円より濃くする。**
     * 0.12 では暗い地図に溶けて範囲が見えなかった（2026-11-18 に画面で確かめた）
     */
    blurOpacity: number;
    /** 名札。**`poi.js` と同じ字と縁取り**（新しい色を足していない） */
    font: string;
    textColor: string;
    haloColor: string;
};
/**
 * 中心から半径 `meters` の円を、地表の点で並べた GeoJSON にする。
 *
 * **画面の円ではなく地表の円。**倍率を変えても同じ場所を囲む。
 *
 * @param {[number, number]} center `[経度, 緯度]`（GeoJSON と同じ並び）
 * @param {number} meters 半径（m）
 * @param {number} [steps] 円周の分割数
 * @returns {any} Polygon の Feature
 */
export declare function circleFeature(center: [number, number], meters: number, steps?: number): any;
/**
 * 人が読む形の半径。**単位を混ぜない。**
 *
 * 「800 m」と「0.8 km」なら前者のほうが歩く距離として読みやすい。
 * 1000 m 以上で km へ切り替える。
 * @param {number} meters
 */
export declare function formatRadius(meters: number): string;
/**
 * source と layer を組む。面と縁の 2 枚。
 *
 * **縁だけにしない。**面が無いと「内側なのか外側なのか」が一目で読めない。
 * **面だけにもしない。**薄い面は、縮小すると境界が消える。
 *
 * ## だいたいの場所（`blur` と `label`）
 *
 * 店の場所が「駅から 500 m のあたり」のような**範囲**でしか示されないとき、
 * 点や縁のはっきりした円で出すと、**実際より正確そうに見えて誤読を生む**。
 *
 * - `blur`（m）を渡すと、半径を挟んで `blur` の幅に輪を重ね、外へ行くほど薄くする。
 *   **縁の線は引かない**（はっきりした線は「ちょうどここ」と読まれる）。
 *   **ぼかしも地表の m。**画面のピクセルでぼかすと、倍率で指す範囲が変わる
 * - `label` を渡すと、中心に名札を置く。範囲どうしが重なったら、名札は
 *   位置をずらし、それでも置けなければ出さない（**重ねて読めなくしない**）
 *
 * @param {{
 *   id: string,
 *   center: [number, number],
 *   radius: number,
 *   color?: string,
 *   steps?: number,
 *   fillOpacity?: number,
 *   blur?: number,
 *   label?: string,
 * }} input
 */
export declare function buildCircleSpec(input: {
    id: string;
    center: [number, number];
    radius: number;
    color?: string;
    steps?: number;
    fillOpacity?: number;
    blur?: number;
    label?: string;
}): {
    sourceId: string;
    source: {
        type: string;
        data: any;
    };
    layers: ({
        id: string;
        type: string;
        source: string;
        paint: {
            "fill-color": string;
            "fill-opacity": unknown;
        };
    } | {
        id: string;
        type: string;
        source: string;
        paint: {
            "line-color": string;
            "line-width": number;
        };
    })[];
} | {
    sourceId: string;
    source: {
        type: string;
        data: {
            type: string;
            features: any[];
        };
    };
    layers: any[];
};
/**
 * 名札の layer。**形で渡す範囲（`fill-blur.js`）でも同じものを使う**（字も縁取りも揃える）。
 * @param {string} id
 */
export declare function labelLayer(id: string): {
    id: string;
    type: string;
    source: string;
    filter: (string | string[])[];
    layout: {
        "text-field": string[];
        "text-font": string[];
        "text-size": number;
        "text-allow-overlap": boolean;
        "text-variable-anchor": string[];
        "text-radial-offset": number;
    };
    paint: {
        "text-color": string;
        "text-halo-color": string;
        "text-halo-width": number;
    };
};
