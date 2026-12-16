import { readTheme } from "./palette.js";
export declare class MmjMap extends HTMLElement {
    #private;
    /** @type {any} */
    map: any;
    /**
     * 置き手が入れた子（`<mmj-poi>`・`<mmj-cluster>` など）。地図が自分で入れたものは除く。
     * **0.15.0 から子は DOM に残る**ので `getElementById` でも見つかる。前の版との互換のために残す。
     * @returns {Element[]}
     */
    get adopted(): Element[];
    /**
     * 置き手が入れた子を `id` で引く（`<mmj-marker draggable id="shop">` の `reset()` を呼ぶときなど）。
     * @param {string} id
     * @returns {Element | null}
     */
    getPart(id: string): Element | null;
    /**
     * **一覧から選ぶ口。**中の `<mmj-poi>`・`<mmj-cluster>` に id を渡し、
     * 持っている部品がその点まで寄って選ぶ。
     *
     * 地図の側にも置く理由: **部品は地図を作るときに DOM から外れる**ので、
     * あとから `getElementById` で部品を探しても見つからない（2026-11-19 に確かめ用の頁で踏んだ）。
     * 地図はいつでも `document.querySelector("mmj-map")` で見つかる。
     *
     * @param {string | number} id 部品の `card-id` / `id-key` の値
     * @returns {boolean} どれかの部品が選べたら `true`
     */
    select(id: string | number): boolean;
}
