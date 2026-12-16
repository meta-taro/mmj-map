/**
 * 左下の角を浮かせ始める。**同じ地図で何度呼んでも、見張りは 1 つ。**
 * 操作盤を足したあとに呼ぶ（足した箱の幅で測り直す）。返す関数で、呼んだぶんを外す。
 *
 * @param {any} map
 * @returns {() => void}
 */
export declare function liftBottomLeft(map: any): () => void;
