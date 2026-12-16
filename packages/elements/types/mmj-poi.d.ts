import { buildPoiSpec } from "./poi.js";
import { mountSearch } from "./search-dom.js";
export declare class MmjPoi extends HTMLElement {
    #private;
    /**
     * 置き手がつなぐ住所検索。**MMJ は持たない**（PRD §2・D-033）。
     * 名前で当たらなかった問いだけを渡し、`[経度, 緯度]` を受け取る。
     *
     * **ふつうの欄にしない。**部品を読み込む前に付けた値を、欄の初期値（null）が
     * 上書きして消す（実測・2026-10-23、つないだのに一度も呼ばれなかった）。
     * 読み込む前の値は `connectedCallback` で拾い直す。
     */
    get geocode(): ((query: string) => unknown) | null;
    set geocode(value: ((query: string) => unknown) | null);
    /**
     * **一覧から選ぶ口。**その点まで寄り、カードを開く（`list` で選んだときと同じ）。
     * **見つからなければ何もしない**（推測した点へ飛ばない）。
     *
     * @param {string | number} id `card-id` の値
     * @returns {boolean} 開けたら `true`
     */
    select(id: string | number): boolean;
}
