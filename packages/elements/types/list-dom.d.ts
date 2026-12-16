/**
 * 一覧の見た目。**色は読み込んだスタイルから借りる**（カードと同じ 3 色）。
 *
 * **作った一覧にだけ当てる。**HTML にある一覧は置く側の持ち物なので、
 * こちらが見た目を決めない（`aria-current` の印だけ付ける）。
 *
 * @param {{ background: string, text: string, border: string }} colors
 * @param {string} className
 */
export declare function buildListStyle(colors: {
    background: string;
    text: string;
    border: string;
}, className: string): string;
/**
 * その配色の CSS を `<head>` へ 1 枚だけ入れ、使うクラス名を返す。
 *
 * **配色ごとに分ける。**1 枚を共有すると、配色違いの地図を並べたとき
 * 最初の 1 枚の色が全部へ効く（吹き出しと操作系と同じ理由）。
 *
 * @param {{ background: string, text: string, border: string }} colors
 * @returns {string} 一覧に付けるクラス名
 */
export declare function ensureListContrast(colors: {
    background: string;
    text: string;
    border: string;
}): string;
/**
 * 一覧を地図へ繋ぐ。
 *
 * @param {{
 *   container: HTMLElement,
 *   entries: readonly import("./list.js").ListEntry[],
 *   className: string,
 *   onPick: (id: string) => void,
 * }} input
 * @returns {{ mark: (id: string | null) => void, destroy: () => void }}
 */
export declare function mountList(input: {
    container: HTMLElement;
    entries: readonly import("./list.js").ListEntry[];
    className: string;
    onPick: (id: string) => void;
}): {
    mark: (id: string | null) => void;
    destroy: () => void;
};
