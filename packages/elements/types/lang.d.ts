/**
 * ラベルをどの言語で出すかを決める。**ここは純粋関数。**
 *
 * **地域ごとにスタイルを増やさない。**スタイルは 6 枚のままで、
 * 読み込んだあとに `text-field` を差し替える（`palette.js` が色に対してやっているのと同じ）。
 * 地域 × 配色でスタイルを持つと、**6 枚が 24 枚 48 枚と増えて破綻する**。
 *
 * ```html
 * <mmj-map tiles="..." style-url="/styles/modern-dark.json" lang="zh-Hant"></mmj-map>
 * ```
 *
 * **上流が持っているキーは実測すること。**大阪のタイルで数えた結果（2026-09-21）:
 *
 *   name:en 508 / name:zh-Hant 20 / name:zh-Hans 20 / name:ko 9 / name:vi 2
 *
 * **`name:zh` は無い。**`zh-Hans` / `zh-Hant` に分かれている。推測で書くと当たらない。
 * 手元のタイルで数えるには `pnpm tile:inspect -- <archive> <z> <x> <y> --layer=places --list`。
 */
/**
 * 属性から言語を読む。読めなければ `null`（**勝手に既定を決めない**）。
 * @param {string | null | undefined} value
 * @returns {string | null}
 */
export declare function readLanguage(value: string | null | undefined): string | null;
/**
 * スタイルのラベルを、指定した言語で出すようにする。
 *
 * @param {any} style 読み込んだスタイル
 * @param {string | null} lang 言語タグ。`null` なら何もしない
 * @returns {{ style: any, applied: number }} `applied` は差し替えたラベル層の数
 */
export declare function applyLanguage(style: any, lang: string | null): {
    style: any;
    applied: number;
};
