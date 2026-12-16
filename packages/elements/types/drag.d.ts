/**
 * ピンを動かして位置を直すための判断。**ここは純粋関数。**DOM も地図も触らない。
 *
 * 住所から付けた座標は、建物の真ん中や道の上に落ちることがある。
 * 人がピンを動かして入口に合わせ、直した緯度経度を受け取る（`<mmj-marker draggable>`）。
 *
 * **動かせる範囲を絞れる**（`drag-radius`）。打ち間違いや指の滑りで、
 * 隣の町までピンが飛んだまま保存されるのを防ぐ。
 */
/**
 * 矢印キー 1 回で動かす量（画面の px）。**既定は細かく**——入口に合わせるのが目的なので、
 * 大きく動かしたいときだけ Shift を押す。
 */
export declare const KEY_STEP: {
    fine: number;
    coarse: number;
};
/**
 * 2 点の間の地表の距離（m）。半正矢の公式。
 * @param {[number, number]} a `[経度, 緯度]`
 * @param {[number, number]} b
 */
export declare function distanceMeters(a: [number, number], b: [number, number]): number;
/**
 * 元の点から `meters` の外へ出た位置を、**同じ向きのまま縁へ戻す。**
 *
 * 縁の外で指を離しても、ピンは「行こうとした向きの、行ける所まで」に止まる
 * （元の点へ戻すと、どこまで動かせるのかが分からない）。
 *
 * 範囲は数十〜数百 m の想定なので、元の点のまわりを平面と見て縮める
 * （1 km でも誤差は 1 m に届かない）。
 *
 * @param {[number, number]} origin
 * @param {[number, number]} target
 * @param {number | null} meters `null` なら絞らない
 * @returns {[number, number]}
 */
export declare function clampWithin(origin: [number, number], target: [number, number], meters: number | null): [number, number];
/**
 * 動かせる範囲（m）を読む。**読めなければ絞らない**（`null`）。
 * 0 や負の数で、ピンを 1 mm も動かせなくしない。
 * @param {string | null | undefined} value
 * @returns {number | null}
 */
export declare function parseRadius(value: string | null | undefined): number | null;
/**
 * 矢印キーを、画面の上で動かす量（px）にする。矢印でなければ `null`。
 * @param {string} key `KeyboardEvent.key`
 * @param {boolean} coarse Shift を押しているか
 * @returns {[number, number] | null}
 */
export declare function arrowStep(key: string, coarse: boolean): [number, number] | null;
/**
 * 動かした結果として渡すもの。**小数 7 桁（約 1 cm）に丸める**——
 * 浮動小数の端数（`135.49590000000001`）を、そのまま保存させない。
 *
 * @param {[number, number]} origin
 * @param {[number, number]} lngLat
 */
export declare function moveDetail(origin: [number, number], lngLat: [number, number]): {
    lng: number;
    lat: number;
    lngLat: [number, number];
    moved: number;
};
