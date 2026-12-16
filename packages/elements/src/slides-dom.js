/**
 * `<mmj-slides>` の札。何枚目か・見出し・説明文・前と次の釦。
 * **判断は `slides.js`（純粋関数）。**ここは並べて、押された・払われたことを伝えるだけ。
 *
 * - **キーボードで全部できる。**札に Tab で届き、矢印・PageUp/PageDown・Home/End で送れる
 * - **マウスでも指でも送れる。**前・次の釦（36px 以上）と、札の上で横に払う
 * - **地図の主役を隠さない。**幅は 340px まで、説明文は高さを抑えて中でスクロールする
 */
import { keyAction, slideParagraphs, swipeDirection } from "./slides.js";

/** これより短い横の動きは、払ったとみなさない（px） */
const SWIPE_THRESHOLD = 40;

/** @param {string} text @param {string} label */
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
    minWidth: "44px",
    minHeight: "36px",
    padding: "4px 10px",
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
 * 札を組む。返す `control` を `map.addControl` に渡す。
 *
 * @param {{
 *   count: number,
 *   onStep: (direction: 1 | -1) => void,
 *   onJump: (to: "first" | "last") => void,
 * }} input
 */
export function createSlidesPanel({ count, onStep, onJump }) {
  const box = document.createElement("div");
  box.className = "maplibregl-ctrl maplibregl-ctrl-group mmj-slides";
  box.tabIndex = 0;
  box.setAttribute("role", "region");
  box.setAttribute("aria-roledescription", "スライド");
  Object.assign(box.style, {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    padding: "10px 12px",
    width: "min(340px, calc(100vw - 32px))",
    boxSizing: "border-box",
    fontSize: "14px",
    lineHeight: "1.6",
    // 横に払う動きをブラウザに取らせない（縦のスクロールは残す）
    touchAction: "pan-y",
  });

  const counter = document.createElement("div");
  Object.assign(counter.style, { fontSize: "12px", opacity: "0.75", fontVariantNumeric: "tabular-nums" });

  const heading = document.createElement("div");
  heading.setAttribute("role", "heading");
  heading.setAttribute("aria-level", "2");
  Object.assign(heading.style, { fontSize: "17px", fontWeight: "700", lineHeight: "1.35" });

  const body = document.createElement("div");
  // 説明文が長くても、地図を覆わない。はみ出したぶんは札の中でスクロールする。
  // **キーボードでも読み切れるように、説明文にも Tab で止まる**（ここでは矢印は送りではなくスクロール）
  Object.assign(body.style, { maxHeight: "28vh", overflowY: "auto" });
  body.tabIndex = 0;
  body.setAttribute("aria-label", "説明文");

  // 変わったことを読み上げる（見出しと説明文をまとめて 1 度）
  const live = document.createElement("div");
  live.setAttribute("aria-live", "polite");
  live.append(heading, body);

  const previous = button("‹ 前", "前のスライド");
  const next = button("次 ›", "次のスライド");
  const nav = document.createElement("div");
  Object.assign(nav.style, { display: "flex", justifyContent: "space-between", gap: "8px" });
  nav.append(previous, next);

  box.append(counter, live, nav);

  previous.addEventListener("click", () => onStep(-1));
  next.addEventListener("click", () => onStep(1));
  box.addEventListener("keydown", (event) => {
    // 釦の上の Enter・空白は、釦を押すことにする（送りと 2 重にしない）
    if (event.target instanceof HTMLButtonElement && (event.key === " " || event.key === "Enter")) return;
    // 修飾キー付き（Alt+← で戻る など）はブラウザのもの
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    // 説明文の中では、矢印・空白・PageUp/PageDown はスクロールに使う
    if (event.target === body && ["ArrowUp", "ArrowDown", " ", "PageUp", "PageDown"].includes(event.key)) return;
    const action = keyAction(event.key);
    if (action === null) return;
    event.preventDefault();
    if ("step" in action) onStep(action.step);
    else onJump(action.to);
  });

  /** @type {{ x: number, y: number } | null} */
  let start = null;
  box.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "touch") start = { x: event.clientX, y: event.clientY };
  });
  box.addEventListener("pointerup", (event) => {
    if (start === null) return;
    const direction = swipeDirection(event.clientX - start.x, event.clientY - start.y, SWIPE_THRESHOLD);
    start = null;
    if (direction !== 0) onStep(direction);
  });
  box.addEventListener("pointercancel", () => (start = null));

  let shown = 0;
  return {
    control: { onAdd: () => box, onRemove: () => box.remove() },

    /** 札の幅（px）。地図の幅に合わせて `mmj-slides.js` が決める @param {number} width */
    setWidth(width) {
      box.style.width = `${width}px`;
    },

    /**
     * 何枚目の横の年だけを替える（`<mmj-timeline>` を直接動かされたとき）。
     * **読み上げる所には触らない**——再生中に毎年、説明文を読み直させない
     * @param {string} when
     */
    setWhen(when) {
      counter.textContent = `${shown + 1} / ${count}${when === "" ? "" : ` ・ ${when}`}`;
    },

    /**
     * @param {number} index
     * @param {{ heading: string, text: string }} slide
     * @param {string} [when] 今の時点の表示（`1990 年`）。`<mmj-timeline>` と一緒に使うとき
     */
    show(index, slide, when = "") {
      shown = index;
      this.setWhen(when);
      heading.textContent = slide.heading;
      heading.hidden = slide.heading === "";
      body.replaceChildren(
        ...slideParagraphs(slide.text).map((text) => {
          const paragraph = document.createElement("p");
          // **文字として入れる。**置き手の文を HTML として読まない
          paragraph.textContent = text;
          paragraph.style.margin = "0 0 6px";
          return paragraph;
        }),
      );
      body.scrollTop = 0;
      box.setAttribute("aria-label", `スライド ${index + 1} / ${count}${slide.heading === "" ? "" : `：${slide.heading}`}`);
      previous.disabled = index === 0;
      next.disabled = index === count - 1;
      // 押せなくなった釦に居たら、札へ戻す（そのままだとキーボードの居場所が頁の頭へ飛ぶ）
      const focused = box.ownerDocument.activeElement;
      if ((focused === previous && previous.disabled) || (focused === next && next.disabled)) box.focus();
      previous.style.opacity = previous.disabled ? "0.4" : "";
      next.style.opacity = next.disabled ? "0.4" : "";
    },
  };
}
