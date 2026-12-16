/**
 * 凡例の箱（`<mmj-fill>`・`<mmj-chart>` が使う）。**見出しを押すと畳める。**
 *
 * 低い地図（携帯で地図の高さ 480px）では、凡例・時間の操作盤・スライドの札を全部広げると
 * 互いに重なり、凡例の最後の行が読めなかった。見出しだけに畳んで始め、押せば開く。
 * 開くか畳むかの判断は `slides.js` の `legendStartsOpen`。
 *
 * `<details>` と `<summary>` で作るので、**Tab で届いて Enter・空白で開け閉めできる**。
 * 色は置き手の地図のスタイルから借りたものを受け取る（ここで色を作らない）。
 */
/**
 * @param {string} title 見出し
 * @param {{ background: string, text: string, border: string }} colors
 * @param {boolean} open 開いて始めるか
 * @returns {{ box: HTMLDetailsElement, body: HTMLElement }}
 */
export declare function legendShell(title: string, colors: {
    background: string;
    text: string;
    border: string;
}, open: boolean): {
    box: HTMLDetailsElement;
    body: HTMLElement;
};
