/**
 * 台風の描き方を決める。純粋関数（GeoJSON と layer の形を返すだけ）。
 *
 * ## 何を描くか
 *
 * 報道で見る形に合わせてある。並びには意味があるので崩さない。
 *
 * | 要素 | 見た目 | 何を言っているか |
 * | --- | --- | --- |
 * | 強風域 | 黄色の面 | 風速 15 m/s 以上 |
 * | 暴風域 | 赤の面（強風域の内側） | 風速 25 m/s 以上 |
 * | 予報円 | 白の破線 | 中心が入ると見込まれる範囲。台風の大きさではない |
 * | 進路線 | 実線（実績）／破線（予報） | 中心が通った道と、これから通る道 |
 * | 中心 | 記号 | いまの中心 |
 *
 * ## 色は作らない
 *
 * 黄色と赤は外界が決めている（気象庁の配色）。独自の色に置き換えると、
 * 赤が弱い側に見えるような誤読を生む。写すもので、作るものではない。
 *
 * ## 予報円を「台風の大きさ」と混同させない
 *
 * 予報円は中心の位置の不確かさで、進むほど大きくなる。暴風域とは別物。
 * 破線にし、塗らないのはそのため。塗ると「この範囲が暴風」と読まれる。
 */
/** 報道で使われている配色。写したもの（作っていない） */
export declare const TYPHOON_COLORS: {
    /** 強風域（15 m/s 以上） */
    gale: string;
    /** 暴風域（25 m/s 以上） */
    storm: string;
    /** 予報円・進路線 */
    track: string;
};
export declare const TYPHOON_DEFAULTS: {
    galeOpacity: number;
    stormOpacity: number;
    /** 円周の分割数。粗いと多角形に見える */
    steps: number;
};
export type TyphoonFrame = {
    /**
     * 時刻の見出し（置く側が書く）
     */
    label: string;
    /**
     * `[経度, 緯度]`
     */
    center: [number, number];
    /**
     * 暴風域の半径（km）
     */
    stormKm?: number;
    /**
     * 強風域の半径（km）
     */
    galeKm?: number;
    /**
     * 予報円の半径（km）
     */
    forecastKm?: number;
    /**
     * 中心気圧（hPa）
     */
    pressure?: number;
    /**
     * これから先の予報か（進路線を破線にする）
     */
    forecast?: boolean;
};
/**
 * 1 時刻ぶんの形。
 *
 * @typedef {object} TyphoonFrame
 * @property {string} label 時刻の見出し（置く側が書く）
 * @property {[number, number]} center `[経度, 緯度]`
 * @property {number} [stormKm] 暴風域の半径（km）
 * @property {number} [galeKm] 強風域の半径（km）
 * @property {number} [forecastKm] 予報円の半径（km）
 * @property {number} [pressure] 中心気圧（hPa）
 * @property {boolean} [forecast] これから先の予報か（進路線を破線にする）
 */
/**
 * 読めない時刻を落とす。途中で欠けていても、地図は殺さない。
 * @param {any} data
 * @returns {TyphoonFrame[]}
 */
export declare function parseTrack(data: any): TyphoonFrame[];
/**
 * いまの時刻の面（強風域・暴風域・予報円）。
 *
 * 外側から順に入れる。あとに入れたものが上に乗るので、
 * 強風域 → 暴風域 の順でないと暴風域が隠れる。
 *
 * @param {readonly TyphoonFrame[]} track
 * @param {number} index
 */
export declare function areaFeatures(track: readonly TyphoonFrame[], index: number): {
    type: string;
    features: any[];
};
/**
 * 進路線。通ってきた道は実線、これからは破線にするため 2 本に分ける。
 *
 * いまの時刻までを実績、それより先を予報とする。
 * `forecast: true` を持つ時刻があれば、そこから先は常に予報として扱う。
 *
 * @param {readonly TyphoonFrame[]} track
 * @param {number} index
 */
export declare function trackFeatures(track: readonly TyphoonFrame[], index: number): {
    type: string;
    features: any[];
};
/**
 * いまの中心（記号と、気圧などの見出し）。
 *
 * @param {readonly TyphoonFrame[]} track
 * @param {number} index
 */
export declare function centerFeatures(track: readonly TyphoonFrame[], index: number): {
    type: string;
    features: {
        type: string;
        properties: {
            label: string;
        };
        geometry: {
            type: string;
            coordinates: [number, number];
        };
    }[];
};
/**
 * source と layer を組む。
 *
 * source は 3 本だけ。時刻が変わっても作り直さず `setData` で差し替える
 * （図形は小さいので、タイルと違って取りに行き直しが起きない）。
 *
 * @param {{id: string, galeOpacity?: number, stormOpacity?: number}} input
 */
export declare function buildTyphoonSpec(input: {
    id: string;
    galeOpacity?: number;
    stormOpacity?: number;
}): {
    sources: {
        id: string;
        source: {
            type: string;
            data: {
                type: string;
                features: never[];
            };
        };
    }[];
    layers: ({
        id: string;
        type: string;
        source: string;
        filter: (string | string[])[];
        paint: {
            "line-opacity"?: undefined;
            "fill-color": string;
            "fill-opacity": number;
            "line-dasharray"?: undefined;
            "line-color"?: undefined;
            "line-width"?: undefined;
            "circle-radius"?: undefined;
            "circle-color"?: undefined;
            "circle-stroke-color"?: undefined;
            "circle-stroke-width"?: undefined;
        };
    } | {
        id: string;
        type: string;
        source: string;
        filter: (string | string[])[];
        paint: {
            "fill-color"?: undefined;
            "fill-opacity"?: undefined;
            "line-color": string;
            "line-width": number;
            "line-dasharray": number[];
            "line-opacity": number;
            "circle-radius"?: undefined;
            "circle-color"?: undefined;
            "circle-stroke-color"?: undefined;
            "circle-stroke-width"?: undefined;
        };
    } | {
        id: string;
        type: string;
        source: string;
        filter: (string | string[])[];
        paint: {
            "fill-color"?: undefined;
            "fill-opacity"?: undefined;
            "line-dasharray"?: undefined;
            "line-color": string;
            "line-width": number;
            "line-opacity": number;
            "circle-radius"?: undefined;
            "circle-color"?: undefined;
            "circle-stroke-color"?: undefined;
            "circle-stroke-width"?: undefined;
        };
    } | {
        filter?: undefined;
        id: string;
        type: string;
        source: string;
        paint: {
            "line-opacity"?: undefined;
            "fill-color"?: undefined;
            "fill-opacity"?: undefined;
            "line-dasharray"?: undefined;
            "line-color"?: undefined;
            "line-width"?: undefined;
            "circle-radius": number;
            "circle-color": string;
            "circle-stroke-color": string;
            "circle-stroke-width": number;
        };
    })[];
};
