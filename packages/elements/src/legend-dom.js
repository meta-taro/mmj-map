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
export function legendShell(title, colors, open) {
  const box = document.createElement("details");
  box.open = open;
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", `凡例 ${title}`);
  box.style.cssText =
    `background:${colors.background};color:${colors.text};` +
    `border:1px solid ${colors.border};border-radius:6px;` +
    "padding:0 8px 6px;font:12px/1.5 system-ui,-apple-system,'Segoe UI'," +
    "'Hiragino Sans','Noto Sans JP',sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.35);";

  const heading = document.createElement("summary");
  heading.textContent = title;
  // **押す目標は 36px。**行の高さ 18px に上下 9px ずつ
  heading.style.cssText = "font-weight:600;padding:9px 0;cursor:pointer;line-height:18px;";

  const body = document.createElement("div");
  box.append(heading, body);
  return { box, body };
}
