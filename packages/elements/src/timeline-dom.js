/**
 * `<mmj-timeline>` の操作盤。今の年を大きく、その下に 前・再生・次・つまみ。
 * **判断は `timeline.js`（純粋関数）。**ここは並べて、押されたことを伝えるだけ。
 *
 * - **今の年は地図の中に大きく出す。**画面を撮って資料へ貼ると、頁の見出しは付いて来ない
 * - **キーボードで全部できる。**釦は Tab で届いて Enter・空白で押せる。つまみは矢印で動く
 * - **マウスでも 1 つずつ送れる。**つまみのほかに、前・次の釦を置く
 * - **押す目標は 36px 以上**
 */

/**
 * @param {string} text @param {string} label
 */
function button(text, label) {
  const element = document.createElement("button");
  element.type = "button";
  element.textContent = text;
  element.setAttribute("aria-label", label);
  // MapLibre の釦の作り（29px の四角で縦に積む）を打ち消して 1 行に並べる
  Object.assign(element.style, {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: "auto",
    height: "auto",
    minWidth: "36px",
    minHeight: "36px",
    padding: "4px 8px",
    border: "1px solid rgba(127, 127, 127, 0.45)",
    borderRadius: "6px",
    font: "inherit",
    fontSize: "15px",
    fontWeight: "600",
    cursor: "pointer",
  });
  return element;
}

/**
 * 操作盤を組む。返す `control` を `map.addControl` に渡す。
 *
 * @param {{
 *   frames: string[],
 *   format: (time: string) => string,
 *   onToggle: () => void, onStep: (direction: 1 | -1) => void, onSeek: (index: number) => void,
 * }} input
 */
export function createTimelinePanel({ frames, format, onToggle, onStep, onSeek }) {
  const box = document.createElement("div");
  box.className = "maplibregl-ctrl maplibregl-ctrl-group mmj-timeline";
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", "時間を送る");
  Object.assign(box.style, {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    padding: "6px 8px",
    width: "min(360px, calc(100vw - 32px))",
    boxSizing: "border-box",
    fontSize: "13px",
    lineHeight: "1.4",
  });

  const now = document.createElement("div");
  // 読み上げは止めているときだけ（再生中に毎回読ませない。`setPlaying` で切り替える）
  now.setAttribute("aria-live", "polite");
  Object.assign(now.style, { fontSize: "28px", fontWeight: "700", lineHeight: "1.15", fontVariantNumeric: "tabular-nums" });

  const previous = button("‹", "前へ");
  // **名前だけで状態を伝える。**名前を替えつつ aria-pressed も付けると「一時停止、押されています」と二重に読まれる
  const toggle = button("▶", "再生");
  const next = button("›", "次へ");

  const slider = document.createElement("input");
  slider.type = "range";
  slider.min = "0";
  slider.max = String(Math.max(0, frames.length - 1));
  slider.step = "1";
  slider.value = "0";
  slider.setAttribute("aria-label", "表示する時点");
  Object.assign(slider.style, { flex: "1 1 120px", minHeight: "36px", margin: "0", cursor: "pointer" });

  const ends = document.createElement("div");
  Object.assign(ends.style, { display: "flex", justifyContent: "space-between", opacity: "0.75", fontVariantNumeric: "tabular-nums" });
  const first = document.createElement("span");
  first.textContent = frames[0] ?? "";
  const last = document.createElement("span");
  last.textContent = frames.at(-1) ?? "";
  ends.append(first, last);

  const controls = document.createElement("div");
  Object.assign(controls.style, { display: "flex", alignItems: "center", gap: "6px" });
  controls.append(previous, toggle, next, slider);
  box.append(now, controls, ends);

  toggle.addEventListener("click", onToggle);
  previous.addEventListener("click", () => onStep(-1));
  next.addEventListener("click", () => onStep(1));
  slider.addEventListener("input", () => onSeek(Number(slider.value)));

  return {
    control: { onAdd: () => box, onRemove: () => box.remove() },

    /** 操作盤そのもの（`<mmj-slides>` が狭い地図で年の表示を引き受けるとき、隠す） */
    element: box,

    /** @param {boolean} playing */
    setPlaying(playing) {
      toggle.textContent = playing ? "❚❚" : "▶";
      toggle.setAttribute("aria-label", playing ? "一時停止" : "再生");
      now.setAttribute("aria-live", playing ? "off" : "polite");
    },

    /** @param {string} time */
    setTime(time) {
      const index = frames.indexOf(time);
      if (index !== -1) slider.value = String(index);
      const text = format(time);
      now.textContent = text;
      slider.setAttribute("aria-valuetext", text);
    },
  };
}
