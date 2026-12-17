/**
 * 置く角。**左下。**左上は頁が自分の帯や凡例を重ねることが多く、見本の頁では
 * 一覧の見出しが頁の帯の下に潜った（手元で実際に・2026-12-17）。左下は縮尺だけで、一覧は上へ伸びる
 */
export declare const PICK_CORNER = "bottom-left";
/**
 * 開いた吹き出しを Esc で閉じる。**閉じたら待つのをやめる**（残すと、次の Esc を横取りする）。
 * @param {any} popup MapLibre の Popup
 */
export declare function closeOnEscape(popup: any): void;
/**
 * @param {{
 *   noun: string,
 *   colors: { background: string, text: string, border: string },
 *   read: () => import("./pick.js").PickEntry[],
 *   onPick: (entry: import("./pick.js").PickEntry) => any,
 * }} input `read` はいま見えているものを返す。`onPick` は開いた吹き出し（無ければ null）を返す
 * @returns {{ onAdd: (map: any) => HTMLElement, onRemove: () => void }} MapLibre の操作盤
 */
export declare function mountPicker({ noun, colors, read, onPick }: {
    noun: string;
    colors: {
        background: string;
        text: string;
        border: string;
    };
    read: () => import("./pick.js").PickEntry[];
    onPick: (entry: import("./pick.js").PickEntry) => any;
}): {
    onAdd: (map: any) => HTMLElement;
    onRemove: () => void;
};
