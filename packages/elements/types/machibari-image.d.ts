/**
 * まち針を、**MMJ の要素を使わない頁**（maplibre-gl を直に使うサイト）へ貸し出す口。
 *
 * ## なぜ要るか
 *
 * 形そのものは `machibari.js` にある（0.8.0 から `<mmj-cluster pin="machibari">` で使える）。
 * ただ、maplibre-gl を直に使っているサイトは要素を置けないので、
 * **同じ形を各リポで手描きしていた**（2026-11-16・導入先から）。
 * ここで「画像を 1 枚作る」と「針先を座標へ合わせる配置」を外へ出し、手描きをやめてもらう。
 *
 * `@mmj-map/elements/machibari` から import する。地図は持たず、`map.addImage` へ渡す画像を返すだけ。
 */
import { drawNeedle, MACHIBARI, needleGeometry, needleOffset } from "./machibari.js";
export { MACHIBARI, drawNeedle, needleGeometry, needleOffset };
/**
 * 絵を 1 枚、倍率つきで描いて `ImageData` にする。**`<mmj-cluster>` も同じものを使う。**
 *
 * @param {number} width CSS px
 * @param {number} height CSS px
 * @param {number} ratio 画面の倍率
 * @param {(context: any) => void} draw
 * @param {(width: number, height: number) => any} [createCanvas] 試験や Node で差し替える
 * @returns {any | null} `ImageData`。描けないときは null
 */
export declare function paintImage(width: number, height: number, ratio: number, draw: (context: any) => void, createCanvas?: (width: number, height: number) => any): any | null;
/**
 * まち針 1 本の画像。`map.addImage(id, image, { pixelRatio })` にそのまま渡せる形で返す。
 *
 * ```js
 * const { image, pixelRatio } = needleImage({ color: "#e4572e" });
 * map.addImage("pin-rest", image, { pixelRatio });
 * ```
 *
 * @param {{ color: string, casing?: string, picked?: boolean, pixelRatio?: number,
 *   createCanvas?: (width: number, height: number) => any }} input
 * @returns {{ image: any, pixelRatio: number } | null}
 */
export declare function needleImage(input: {
    color: string;
    casing?: string;
    picked?: boolean;
    pixelRatio?: number;
    createCanvas?: (width: number, height: number) => any;
}): {
    image: any;
    pixelRatio: number;
} | null;
/**
 * symbol 層の `layout` に混ぜる配置。**針先がその点の座標を指す。**
 *
 * maplibre の既定（`icon-anchor: center`）のままだと、絵の真ん中が座標に乗り、
 * **針先は別の場所を指す**。必ずこれを混ぜる。
 *
 * @param {boolean} [picked]
 * @returns {{ "icon-anchor": "top-left", "icon-offset": [number, number],
 *   "icon-allow-overlap": true, "icon-ignore-placement": true }}
 */
export declare function needleLayout(picked?: boolean): {
    "icon-anchor": "top-left";
    "icon-offset": [number, number];
    "icon-allow-overlap": true;
    "icon-ignore-placement": true;
};
