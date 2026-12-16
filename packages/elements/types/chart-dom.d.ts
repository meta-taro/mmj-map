/**
 * グラフ 1 つ分の要素。**キーボードで届き、値を読み上げられる**（色だけでは伝わらない）。
 * マウスを載せたときも同じ文が出る。
 *
 * @param {import("./chart.js").ChartItem} item
 * @param {{ kind: "bar" | "pie", max: number, size: number, unit: string, outline: string }} options
 */
export declare function renderChart(item: import("./chart.js").ChartItem, options: {
    kind: "bar" | "pie";
    max: number;
    size: number;
    unit: string;
    outline: string;
}): {
    element: HTMLDivElement;
    width: number;
    height: number;
};
/**
 * **描いてある要素の中身だけを差し替える。**年を送るたびに要素ごと作り直すと、
 * Tab で止まっていた人の居場所が消え、読み上げも頭からやり直しになる。
 *
 * @param {HTMLElement} box
 * @param {import("./chart.js").ChartItem} item
 * @param {{ kind: "bar" | "pie", max: number, size: number, unit: string, outline: string }} options
 */
export declare function updateChart(box: HTMLElement, item: import("./chart.js").ChartItem, options: {
    kind: "bar" | "pie";
    max: number;
    size: number;
    unit: string;
    outline: string;
}): {
    width: number;
    height: number;
};
/**
 * 凡例の中身。**色だけ出しても、何の色かは誰にも分からない。**
 *
 * @param {string} title
 * @param {{ label: string, color: string }[]} entries
 * @param {{ background: string, text: string, border: string }} colors
 * @param {string} [note] 物差しの説明（「棒の高さは全部の国で同じ物差し」など）
 */
export declare function renderChartLegend(title: string, entries: {
    label: string;
    color: string;
}[], colors: {
    background: string;
    text: string;
    border: string;
}, note?: string, open?: boolean): HTMLDetailsElement;
