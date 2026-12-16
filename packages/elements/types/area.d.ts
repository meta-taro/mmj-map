export type LngLat = [number, number];
/**
 * 範囲までの距離（m）。**中にいれば 0。**
 *
 * **読めない入力には null を返す。**作った距離で並べると、無い範囲が先頭に来る。
 *
 * @param {LngLat} point `[経度, 緯度]`
 * @param {{ center: LngLat, radius: number } | any} area
 * @returns {number | null}
 */
export declare function distanceToArea(point: LngLat, area: {
    center: LngLat;
    radius: number;
} | any): number | null;
