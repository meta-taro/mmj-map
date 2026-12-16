export declare const FILL_BLUR: {
    /** 縁での濃さ（＝内側の濃さ）。**縁の線が無いぶん濃くする。**円のぼかしと同じ */
    opacity: number;
};
export declare const BLUR_RASTER: {
    /** 画像の長い辺の上限。**携帯でも作れる大きさ**（1024² で 100 万画素） */
    maxSide: number;
    /** ぼかしの幅に、何画素を割くか。**少ないと段が見える** */
    pixelsPerBlur: number;
};
/** 同じ source に形と名札の点を入れるとき、塗りは形だけを拾う（Multi を返す版もある） */
export declare const SHAPES: (string | boolean | string[])[];
/**
 * 形だけを拾った**新しい** FeatureCollection と、南北の真ん中の緯度。
 * **描ける形が 1 つも無ければ null**（推測した場所を描かない）。
 * @param {any} geojson FeatureCollection / Feature / Polygon / MultiPolygon
 * @returns {{ data: any, latitude: number } | null}
 */
export declare function prepareAreas(geojson: any): {
    data: any;
    latitude: number;
} | null;
/**
 * 名札を置く点。**必ず形の内側に置く。**
 *
 * 重心はコの字や三日月では形の外へ落ちる。形の南北の真ん中を東西に切り、
 * 内側にあたる区間のうち**いちばん長い区間の真ん中**に置く（穴の上には置かない）。
 *
 * @param {any} collection prepareAreas の data
 * @param {string} key 名前の入った属性
 * @param {string} [keep] 点へ写す属性（札の色を決める値）
 */
export declare function labelPoints(collection: any, key: string, keep?: string): any[];
/**
 * ぼかした範囲を描く画像の濃さ（0〜255）と、地表に貼る 4 隅。
 *
 * - 画素は**メルカトルで等間隔**に並べる（MapLibre は画像をメルカトルの上で引き伸ばす）
 * - 形の内側は 255、外側は形までの距離 d（m）で `255 × (1 − d / blur)`、`blur` より先は 0
 * - 画像の大きさは `BLUR_RASTER.maxSide` まで。広い範囲では 1 画素が粗くなる
 *   （縮めて見る広さなので、ぼかしの段は目立たない）
 *
 * @param {any} collection prepareAreas の data
 * @param {number} blur m
 */
export declare function blurRaster(collection: any, blur: number): {
    width: number;
    height: number;
    metersPerPixel: number;
    alpha: Uint8ClampedArray<ArrayBuffer>;
    coordinates: [[number, number], [number, number], [number, number], [number, number]];
};
