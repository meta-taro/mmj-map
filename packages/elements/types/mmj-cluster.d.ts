/**
 * `<mmj-cluster>` — 点が多いときに、まとめて描く。
 *
 * ```html
 * <mmj-map tiles="..." style-url="...">
 *   <mmj-cluster src="/data/points.geojson" radius="50" max-zoom="14"></mmj-cluster>
 * </mmj-map>
 * ```
 *
 * **まとめる計算は MapLibre が持っている。**この部品がやるのは 4 つだけ。
 *   1. スタイルが読み終わってから source / layer を足す（先に足すと例外で落ちる）
 *   2. まとまりを押したら、そこが解ける zoom まで寄る
 *   3. ばらの点を押したら、**その点の中身をイベントで渡す**
 *      （ポップアップの形は使う側が決める。ここで決めると厚くなる・PRD §3）
 *   4. 外れるときに、足したものを片付ける
 *
 * **一覧と繋ぐ**（`id-key` があるとき）: 地図を動かし終えるたびに、見えている範囲の
 * 点の id を `mmj-visible` で渡す。外から `select(id)` を呼ぶと、その点まで寄って選ぶ。
 * 一覧の見た目は作らない（導入先の UI のもの）。
 *
 * `pin="machibari"` のときは、まとまりを**種別の割合の輪**、ばらの点を
 * **まち針の斜め刺し**で描く。絵は描こうとしたぶんだけ作る（`machibari.js`）。
 */
import { buildClusterSpec } from "./cluster.js";
export declare class MmjCluster extends HTMLElement {
    #private;
    /**
     * **一覧から選ぶ口。**その点まで寄り、選んだ状態にする。
     *
     * まとまりが解ける所まで寄る（丸の中に隠れたままでは、どれを選んだか分からない）。
     * 今より引かない。**見つからなければ何もしない**（推測した点へ飛ばない）。
     *
     * @param {string | number} id `id-key` の値
     * @returns {boolean} 寄れたら `true`
     */
    select(id: string | number): boolean;
}
