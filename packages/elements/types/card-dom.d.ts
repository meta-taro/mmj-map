/**
 * カードの見た目。**色は読み込んだスタイルから借りる**（吹き出しと同じ 3 色）。
 *
 * `className` を配色ごとに分けるのは吹き出しと同じ理由
 * （1 ページに配色違いを並べると、最初の 1 枚の色が全部へ効く）。
 *
 * @param {{ background: string, text: string, border: string }} colors
 * @param {string} className
 */
export declare function buildCardStyle(colors: {
    background: string;
    text: string;
    border: string;
}, className: string): string;
/**
 * 見出しバーの中身を組む。**状態が変わるたびに入れ替える。**
 *
 * @param {{
 *   state: import("./card.js").CardState,
 *   act: (action: any) => void,
 *   siblings?: number,
 * }} input
 * @returns {HTMLElement}
 */
export declare function buildCardBar(input: {
    state: import("./card.js").CardState;
    act: (action: any) => void;
    siblings?: number;
}): HTMLElement;
/**
 * カードを動かす。**状態を持つのはここだけ。**
 *
 * @param {{
 *   body: HTMLElement,
 *   container: HTMLElement,
 *   popup: any,
 *   className: string,
 *   initial: import("./card.js").CardState,
 *   siblings?: number,
 *   onStep?: (delta: number) => void,
 *   onShape?: (state: import("./card.js").CardState) => void,
 *   mini?: () => Node | null,
 * }} input
 */
export declare function mountCard(input: {
    body: HTMLElement;
    container: HTMLElement;
    popup: any;
    className: string;
    initial: import("./card.js").CardState;
    siblings?: number;
    onStep?: (delta: number) => void;
    onShape?: (state: import("./card.js").CardState) => void;
    mini?: () => Node | null;
}): {
    content: HTMLDivElement;
    act: (action: "open" | "prev" | "next" | "maximize" | "restore" | "close") => void;
    /** いま出ている面。**地図をどれだけ送るかを決めるのに要る**（無ければ null） */
    pane: () => HTMLElement | null;
    /** 吹き出しを地図へ足した後に呼ぶ。**足す前は掴めない** */
    sync: () => void;
    /**
     * 中身だけ入れ替える。**容れ物は作り直さない。**
     *
     * 最大化していたら最大化のまま、吹き出しなら吹き出しのまま差し替わる。
     * **隣の店へ送るのに閉じて開き直すと、状態が毎回戻る。**
     *
     * @param {HTMLElement} next
     */
    setBody(next: HTMLElement): void;
    /**
     * 目印が外れたときに呼ぶ。**聞きっぱなしにしない。**
     *
     * **吹き出しへは戻さない**（`collapse()` を呼ばない）。
     * 閉じたあとの吹き出しに中身を入れ直そうとすることになる。
     */
    destroy(): void;
};
