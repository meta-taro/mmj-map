/**
 * 年ごとの数を時間で動かす（`<mmj-timeline>`）の判断。DOM は触らない。
 *
 * 動かす側（塗り分け・グラフ）は、列の名前に `{time}` を書いておく（`co2_{time}`）。
 * 今の年が変わると、`{time}` を置き換えた列を読み直す。
 */
/**
 * 並ぶ年（区切り）を作る。
 *
 * - `frames` を書けば、そのまま（飛び飛びの年・年でない区切りにも使える）
 * - 無ければ `from`〜`to` を `step` ずつ。割り切れなくても `to` を最後に入れる
 * - 読めなければ空
 *
 * @param {{ frames?: string | null, from?: string | null, to?: string | null, step?: string | null }} input
 * @returns {string[]}
 */
export declare function parseFrames(input: {
    frames?: string | null;
    from?: string | null;
    to?: string | null;
    step?: string | null;
}): string[];
/**
 * 次（`direction` 1）か前（-1）の区切り。端では止まる。`loop` なら頭へ戻る。
 * 並びに無い値からは、頭から始める。
 *
 * @param {string[]} frames
 * @param {string} current
 * @param {1 | -1} direction
 * @param {boolean} loop
 */
export declare function stepFrame(frames: string[], current: string, direction: 1 | -1, loop: boolean): string;
/**
 * `{time}` を今の区切りで置き換える。
 * @param {string} template
 * @param {string} time
 */
export declare function fillTemplate(template: string, time: string): string;
/**
 * 属性のうち `{time}` を含むもの（名前 → 書かれた型）。
 * **置き手が「年で変わる」と書いた所だけを動かす。**ほかの属性には触らない。
 *
 * @param {Iterable<{ name: string, value: string }>} attributes
 * @returns {Map<string, string>}
 */
export declare function pickTemplates(attributes: Iterable<{
    name: string;
    value: string;
}>): Map<string, string>;
/**
 * 操作盤を、右下の帰属表示の上へどれだけ上げるか（px）。
 * **横に重なるときだけ上げる。**狭い画面では出典が折れて左端まで届き、操作盤の釦を隠す。
 *
 * @param {{ left: number, right: number }} panel
 * @param {{ left: number, right: number, height: number }} corner
 * @param {number} gap
 */
export declare function liftAbove(panel: {
    left: number;
    right: number;
}, corner: {
    left: number;
    right: number;
    height: number;
}, gap: number): number;
