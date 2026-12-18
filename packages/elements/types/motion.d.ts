/**
 * **動きを減らす設定を守る。**
 *
 * OS や端末で「動きを減らす」にしている人は、画面が勝手に動くと酔ったり、
 * 読んでいる所を見失ったりする（WCAG 2.2.2・2.3.3）。
 *
 * 地図の寄せ（`easeTo`・`flyTo`）は **MapLibre が自分で止める**（`essential` を付けない限り）。
 * ここで扱うのは、MMJ が自分で始める動き——`autoplay` で**勝手に始まる再生**だけ。
 * 押して始めた再生は止めない（本人が選んだ動きなので）。
 */
export type MatchMedia = (query: string) => {
    matches: boolean;
};
/**
 * @param {MatchMedia | undefined} [match] 試験で差し替える。既定は窓の `matchMedia`
 * @returns {boolean}
 */
export declare function reducesMotion(match?: MatchMedia | undefined): boolean;
/**
 * `autoplay` で勝手に始めてよいか。**動きを減らす設定なら始めない**（再生の釦は残る）
 *
 * @param {{ hasAttribute(name: string): boolean }} element
 * @param {MatchMedia | undefined} [match]
 * @returns {boolean}
 */
export declare function autoplays(element: {
    hasAttribute(name: string): boolean;
}, match?: MatchMedia | undefined): boolean;
