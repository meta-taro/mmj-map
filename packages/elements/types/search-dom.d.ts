/**
 * 作った窓の見た目。**色は読み込んだスタイルから借りる**（一覧と同じ 3 色）。
 *
 * @param {{ background: string, text: string, border: string }} colors
 * @param {string} className
 */
export declare function buildSearchStyle(colors: {
    background: string;
    text: string;
    border: string;
}, className: string): string;
/**
 * その配色の CSS を `<head>` へ 1 枚だけ入れ、使うクラス名を返す。
 *
 * @param {{ background: string, text: string, border: string }} colors
 * @returns {string}
 */
export declare function ensureSearchContrast(colors: {
    background: string;
    text: string;
    border: string;
}): string;
/**
 * 窓を地図へ繋ぐ。
 *
 * @param {{
 *   target: HTMLElement,
 *   index: readonly import("./search.js").SearchEntry[] | null,
 *   list: HTMLElement | null,
 *   className: string,
 *   geocoder: () => ((query: string) => unknown) | null,
 *   onOpen: (id: string) => void,
 *   onPlace: (lngLat: [number, number]) => void,
 *   onSearch: (detail: { query: string, via: "name" | "geocode" | "none", id?: string, lngLat?: [number, number] }) => void,
 * }} input `index` は一覧を読み終える前なら `null`（読み終えたら `setIndex` で渡す）
 * @returns {{ destroy: () => void, setIndex: (index: readonly import("./search.js").SearchEntry[]) => void }}
 */
export declare function mountSearch(input: {
    target: HTMLElement;
    index: readonly import("./search.js").SearchEntry[] | null;
    list: HTMLElement | null;
    className: string;
    geocoder: () => ((query: string) => unknown) | null;
    onOpen: (id: string) => void;
    onPlace: (lngLat: [number, number]) => void;
    onSearch: (detail: {
        query: string;
        via: "name" | "geocode" | "none";
        id?: string;
        lngLat?: [number, number];
    }) => void;
}): {
    destroy: () => void;
    setIndex: (index: readonly import("./search.js").SearchEntry[]) => void;
};
