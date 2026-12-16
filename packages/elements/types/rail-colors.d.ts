/**
 * 鉄道の線を、事業者が決めた路線色で描く。**ここは純粋関数と、写した色の表。**
 *
 * 路線色は**写すもの**であって作るものではない。独自の配色に置き換えると、
 * 駅の案内板と地図の色が食い違い、読む人が乗り違える。
 *
 * ```html
 * <mmj-map tiles="..." style-url="/styles/modern-dark.json" rail-colors></mmj-map>
 * ```
 *
 * **タイルに色は入っていない。**上流（Protomaps）は鉄道に `name` / `ref` / `kind_detail` を
 * 残すが、OSM の `colour` は落としている。`network` / `operator` も無い（大阪で実測・2026-11-30）。
 * だから**名前（`name:ja`）の一部で引く**。
 *
 * **名前で事業者が決まらない線は、表に載せない。**「東海道本線」は東京・名古屋・大阪を通り、
 * 事業者ごとに色が違う。名前だけで当てると、東京の線に大阪の色が付く。
 * 載せなかった線は、スタイルが元から持っている色のまま描く。
 *
 * **スタイルは 6 枚のまま触らない。**読み込んだあとに `rail` の `line-color` を差し替える
 * （`lang.js` がラベルに対してやっているのと同じ）。色は配色に依らず同じ値を使う。
 * 駅の案内板の色は、地図の配色が昼でも夜でも変わらないため。
 */
export type RailLine = {
    /**
     * 名前に含まれる文字列。**他の地域の線と重ならない長さで書く**
     */
    match: string;
    /**
     * どの名前で引くか（既定は `name:ja`）。**海外の線は `name:ja` を持たない**ことが多いので、
     * その土地の言葉の `name` で引く（台北・上海・ソウルで実測・2026-12-01）
     */
    key?: string;
    /**
     * 名前**全体**が一致したときだけ当てる。短い名前のため
     * （ソウルの「1호선」は「인천 도시철도 1호선」＝仁川の別の線の一部でもある）
     */
    exact?: boolean;
    /**
     * 事業者が決めた色（`#RRGGBB`）
     */
    color: string;
    /**
     * 事業者
     */
    operator?: string;
    /**
     * 色の出どころ
     */
    source?: string;
};
/**
 * 写した路線色（大阪・2026-11-30 に事業者のサイトから写した）。
 * **上から順に当てる。**先に書いたものが後の名前を含んでいると、後のものに届かない（試験で見ている）。
 *
 * **載せていないもの**と、その理由:
 *
 * - **JR 西日本** — 路線記号の色は駅ナンバリングの PDF にしか無く、値を読み取れていない。
 *   百科事典の値は 1 路線に 2 つずつあって、どちらが正か決められない。確かでない色より灰色を選んだ
 * - **京阪・阪神** — 路線ごとの色を出していない（会社の色だけ）
 * - **新幹線** — 路線色が無い
 *
 * 阪急は同じサイトの中に値が 2 組ある（駅の頁と部品の CSS）。**駅の頁の値**を写した。
 * 近鉄は CSS の記号（`opt-line-a` など）を駅ナンバリングの記号で路線に当てた。
 *
 * @type {readonly RailLine[]}
 */
export declare const RAIL_LINES: readonly RailLine[];
/**
 * 属性があれば入れる。**既定では入れない。**入れると、すべての地図の見え方が変わるため。
 * @param {string | null | undefined} value `getAttribute("rail-colors")`
 * @returns {boolean}
 */
export declare function readRailColors(value: string | null | undefined): boolean;
/**
 * 名前で色を選ぶ式を作る。どれにも当たらなければ `fallback`（スタイルの色）。
 *
 * @param {readonly { match: string, color: string, key?: string, exact?: boolean }[]} lines
 * @param {unknown} fallback 元の `line-color`。式のこともある（配色の差し替えで）
 * @returns {unknown}
 */
export declare function railColorExpression(lines: readonly {
    match: string;
    color: string;
    key?: string;
    exact?: boolean;
}[], fallback: unknown): unknown;
/**
 * スタイルの `rail` の色を、路線色へ差し替える。**元のスタイルは書き換えない。**
 *
 * @param {any} style 読み込んだスタイル
 * @param {readonly { match: string, color: string, key?: string, exact?: boolean }[]} [lines]
 * @returns {{ style: any, applied: number }} `applied` は差し替えたレイヤの数
 */
export declare function applyRailColors(style: any, lines?: readonly {
    match: string;
    color: string;
    key?: string;
    exact?: boolean;
}[]): {
    style: any;
    applied: number;
};
