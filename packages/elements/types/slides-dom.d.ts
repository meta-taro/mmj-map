/**
 * 札を組む。返す `control` を `map.addControl` に渡す。
 *
 * @param {{
 *   count: number,
 *   onStep: (direction: 1 | -1) => void,
 *   onJump: (to: "first" | "last") => void,
 * }} input
 */
export declare function createSlidesPanel({ count, onStep, onJump }: {
    count: number;
    onStep: (direction: 1 | -1) => void;
    onJump: (to: "first" | "last") => void;
}): {
    control: {
        onAdd: () => HTMLDivElement;
        onRemove: () => void;
    };
    /** 札の幅（px）。地図の幅に合わせて `mmj-slides.js` が決める @param {number} width */
    setWidth(width: number): void;
    /**
     * 何枚目の横の年だけを替える（`<mmj-timeline>` を直接動かされたとき）。
     * **読み上げる所には触らない**——再生中に毎年、説明文を読み直させない
     * @param {string} when
     */
    setWhen(when: string): void;
    /**
     * @param {number} index
     * @param {{ heading: string, text: string }} slide
     * @param {string} [when] 今の時点の表示（`1990 年`）。`<mmj-timeline>` と一緒に使うとき
     */
    show(index: number, slide: {
        heading: string;
        text: string;
    }, when?: string): void;
};
