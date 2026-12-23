/** 番号の丸の半径と、矢印の大きさ（画面の px）。広げても同じ大きさで見えるよう、描くたびに図の単位へ直す */
export declare const BADGE_PX = 11;
export declare const ARROW_PX = 7;
/**
 * 部品の中身を組み立てる。
 *
 * @param {HTMLElement} host
 * @param {[number, number, number, number]} viewBox
 */
export declare function buildFloor(host: HTMLElement, viewBox: [number, number, number, number]): {
    from: HTMLSelectElement;
    to: HTMLSelectElement;
    fromSearch: HTMLInputElement;
    toSearch: HTMLInputElement;
    stepFree: HTMLInputElement;
    frame: HTMLDivElement;
    stage: HTMLDivElement;
    image: HTMLImageElement;
    overlay: SVGElement;
    zoomIn: HTMLButtonElement;
    zoomOut: HTMLButtonElement;
    reset: HTMLButtonElement;
    notice: HTMLParagraphElement;
    title: HTMLParagraphElement;
    steps: HTMLOListElement;
};
export type FloorParts = ReturnType<typeof buildFloor>;
/** @typedef {ReturnType<typeof buildFloor>} FloorParts */
/**
 * 選択肢を入れ直す。件数の行（`heading`）は選べない行として先頭に置き、それを選んだ形で出す。
 *
 * @param {HTMLSelectElement} select
 * @param {{ heading: string | null, options: { value: string, label: string }[] }} list
 * @param {string} chosen
 */
export declare function fillChoices(select: HTMLSelectElement, list: {
    heading: string | null;
    options: {
        value: string;
        label: string;
    }[];
}, chosen: string): void;
/**
 * 線・矢印・番号を描き直す。`unit` は図の 1 単位が画面で何 px か（広げた倍率込み）。
 *
 * @param {SVGElement} overlay
 * @param {{ line: string, arrows: { x: number, y: number, angle: number }[], steps: { number: number, x: number, y: number }[], goal: { x: number, y: number } | null, label: string, unit: number }} drawing
 */
export declare function drawRoute(overlay: SVGElement, drawing: {
    line: string;
    arrows: {
        x: number;
        y: number;
        angle: number;
    }[];
    steps: {
        number: number;
        x: number;
        y: number;
    }[];
    goal: {
        x: number;
        y: number;
    } | null;
    label: string;
    unit: number;
}): undefined;
/** 上下の道で着く所の前に置く語 */
export declare const ARRIVE_LABEL = "\u7740\u304F\u6240\uFF1A";
/**
 * 手順の文を並べる。**図の番号と同じ順・同じ数**（図の ① と文の 1. が食い違わない）。
 * 上下の道で着く所があれば、文の下に添える（文には降りる階が書いてないため）。
 *
 * @param {HTMLOListElement} list
 * @param {readonly { text: string, arrive?: string }[]} steps
 */
export declare function renderSteps(list: HTMLOListElement, steps: readonly {
    text: string;
    arrive?: string;
}[]): void;
