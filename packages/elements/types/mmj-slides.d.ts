import { createSlidesPanel } from "./slides-dom.js";
export type SlideWithText = import("./slides.js").Slide & {
    text: string;
};
/**
 * @typedef {import("./slides.js").Slide & { text: string }} SlideWithText
 */
export declare class MmjSlides extends HTMLElement {
    #private;
    /**
     * 何枚目かへ行く（0 から）。範囲の外は無視する。
     * @param {number} index
     */
    go(index: number): void;
    next(): void;
    previous(): void;
}
