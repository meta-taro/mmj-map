export type LngLat = [number, number];
/**
 * 同じ道を**逆向きに**戻る区間があるか。
 *
 * **同じ向きにもう一度通るのは数えない。**ずらしても同じ側へ寄るので分かれず、
 * ずらすだけ線が道から外れて見える。そちらは矢印で向きが読める。
 *
 * @param {any} data GeoJSON
 * @returns {boolean}
 */
export declare function retraces(data: any): boolean;
/**
 * 線をずらす幅（px）。**正が進む向きの右、負が左。**
 *
 * - 属性に読める数があれば、その値（`0` で、戻る区間があってもずらさない）
 * - 無ければ、戻る区間があるときだけ**縁取りの半分**——行きと帰りが縁で接して 2 本に並ぶ
 * - 戻る区間が無ければ 0（**いままでの線のまま**）
 *
 * @param {{ attribute: string | null, width: number, retraced: boolean }} input
 * @returns {number}
 */
export declare function sideOffset({ attribute, width, retraced }: {
    attribute: string | null;
    width: number;
    retraced: boolean;
}): number;
/**
 * 線の上に並べる矢印（`>` の形）。**右を指す**——MapLibre は線に沿って置く記号の右を、
 * 線の進む向きへ回す（`symbol-placement: line`）。
 *
 * **画像を持たずに描く。**スプライトはスタイルごとに違い、導入先の自前スタイルには無い。
 * 画素を作って `addImage` へ渡せば、どのスタイルでも出る。
 *
 * **線より大きく描き、線の色で縁を付ける。**線の幅（6px）に収めると小さすぎて模様に見え、
 * はみ出した所が暗い縁取りと溶けて、**矢印が切れ込みにしか見えなかった**（手元で撮って確かめた）。
 *
 * @param {{ size: number, color: string, rim?: string, pixelRatio?: number }} input
 *   `size` は画面の px。`color` は矢印、`rim` はその縁（線の色）。`rim` が無ければ縁なし
 * @returns {{ width: number, height: number, data: Uint8ClampedArray }}
 */
export declare function arrowImage({ size, color, rim, pixelRatio }: {
    size: number;
    color: string;
    rim?: string;
    pixelRatio?: number;
}): {
    width: number;
    height: number;
    data: Uint8ClampedArray;
};
/**
 * 印（矢印・番号）の色。**下の色との対比が大きいほう**を、暗い縁取りの色と白から選ぶ。
 * **新しい色は作らない**——どちらも既に地図の上にある色（線の縁取りの既定・吹き出しの白）。
 *
 * @param {string} color 下の色（線・丸の塗り）
 * @returns {"#111418" | "#FFFFFF"}
 */
export declare function inkOn(color: string): "#111418" | "#FFFFFF";
export type Step = {
    lngLat: LngLat;
    text: string;
    image: string | null;
};
export type NumberedStop = {
    lngLat: LngLat;
    image: string | null;
    numbers: number[];
    texts: string[];
};
/**
 * @typedef {{ lngLat: LngLat, text: string, image: string | null }} Step
 * @typedef {{ lngLat: LngLat, image: string | null, numbers: number[], texts: string[] }} NumberedStop
 */
/**
 * 角の案内に、**歩く順の番号**を振り、同じ角のものを 1 つにまとめる。
 *
 * - **線の形から作った案内（`auto`）は、線の上で前に戻らない。**作った順が歩く順なので、
 *   前の案内より先の辺へだけ寄せる。行って戻る線では、同じ角が 2 度出てくる——
 *   近い辺へ寄せるだけだと、2 度目も 1 度目の場所の番号になる
 * - 書いた案内（`written`）は、いちばん近い所へ寄せる（どこに書くかは置く側の自由）
 * - 同じ角（8m 以内）に 2 つ以上来たら、**1 つの丸に「1・2」**。重ねると下の番号が読めない
 *
 * @param {import("./follow.js").Track | null} track
 * @param {readonly Step[]} written
 * @param {readonly Step[]} auto
 * @returns {NumberedStop[]} 番号の小さい順
 */
export declare function numberStops(track: import("./follow.js").Track | null, written: readonly Step[], auto: readonly Step[]): NumberedStop[];
