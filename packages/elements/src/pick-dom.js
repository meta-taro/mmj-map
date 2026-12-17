/**
 * 地図の上の点や線をキーボードで選ぶ一覧の DOM 側（`<mmj-poi>`・`<mmj-nearby>`・`<mmj-lines>` が使う）。
 * 一覧の中身を決めるのは `pick.js`、ここは画面に出して押下を受けるだけ。
 *
 * ## 見え方
 *
 * **Tab で届いたときだけ見える**（頁の頭の「本文へ飛ぶ」リンクと同じ作り）。
 * マウスと指は点を直接押せるので、いつも出しておくと地図の上が 1 枚ふさがるだけになる。
 * 見えない間も読み上げには届く（`display:none` にしない）。
 *
 * ## キー
 *
 * - Tab で見出しへ届き、Enter・空白で一覧を開く（`<details>` の働き）
 * - 一覧の行で Enter → 押したときと同じものが開く。焦点は行に残る
 * - Esc → 吹き出しが開いていれば、まずそれを閉じる（閉じるのは各部品）。
 *   無ければ一覧を畳んで見出しへ戻る
 */
import { legendShell } from "./legend-dom.js";
import { pickEmptyText, pickTitle } from "./pick.js";

/**
 * 置く角。**左下。**左上は頁が自分の帯や凡例を重ねることが多く、見本の頁では
 * 一覧の見出しが頁の帯の下に潜った（手元で実際に・2026-12-17）。左下は縮尺だけで、一覧は上へ伸びる
 */
export const PICK_CORNER = "bottom-left";

/** Tab で届くまで隠す印。**`display:none` にしない**（読み上げにも Tab にも届かなくなる） */
const HIDE_CLASS = "mmj-pick";
const HIDE_STYLE_ID = "mmj-pick-style";

function ensureHideStyle() {
  if (document.getElementById(HIDE_STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = HIDE_STYLE_ID;
  style.textContent =
    `.${HIDE_CLASS}:not(:focus-within){position:absolute!important;width:1px;height:1px;` +
    "margin:0!important;overflow:hidden;clip-path:inset(50%);white-space:nowrap;}" +
    `.${HIDE_CLASS} button:focus-visible,.${HIDE_CLASS} summary:focus-visible{outline:2px solid currentColor;outline-offset:-2px;}`;
  document.head.append(style);
}

/**
 * 開いた吹き出しを Esc で閉じる。**閉じたら待つのをやめる**（残すと、次の Esc を横取りする）。
 * @param {any} popup MapLibre の Popup
 */
export function closeOnEscape(popup) {
  const onKey = (/** @type {KeyboardEvent} */ event) => {
    // **頁のほかの所（入力欄・自前の窓）が先に受けた Esc は奪わない**
    if (event.key !== "Escape" || event.defaultPrevented) return;
    popup.remove();
  };
  document.addEventListener("keydown", onKey);
  popup.once?.("close", () => document.removeEventListener("keydown", onKey));
}

/**
 * @param {{
 *   noun: string,
 *   colors: { background: string, text: string, border: string },
 *   read: () => import("./pick.js").PickEntry[],
 *   onPick: (entry: import("./pick.js").PickEntry) => any,
 * }} input `read` はいま見えているものを返す。`onPick` は開いた吹き出し（無ければ null）を返す
 * @returns {{ onAdd: (map: any) => HTMLElement, onRemove: () => void }} MapLibre の操作盤
 */
export function mountPicker({ noun, colors, read, onPick }) {
  ensureHideStyle();
  const title = pickTitle(noun);
  const { box, body } = legendShell(title, colors, false);
  box.classList.add("maplibregl-ctrl", HIDE_CLASS);
  box.setAttribute("aria-label", title);
  box.style.maxWidth = "260px";
  const summary = /** @type {HTMLElement} */ (box.querySelector("summary"));

  /** いま開いている吹き出し。Esc をどちらが受けるかを決めるのに使う @type {any} */
  let popup = null;
  /** @type {any} */
  let map = null;

  const render = () => {
    // **この一覧の中に焦点があるときだけ戻す。**同じ地図にもう 1 つ一覧があると、
    // 鍵（`id:3` など）が重なり、隣の一覧の焦点をこちらへ奪う
    const active = /** @type {HTMLElement | null} */ (document.activeElement);
    const focusedKey = active && box.contains(active) ? active.dataset?.pickKey : undefined;
    const entries = read();
    if (entries.length === 0) {
      const empty = document.createElement("p");
      empty.style.cssText = "margin:0;padding:4px 0;max-width:240px;white-space:normal;";
      empty.textContent = pickEmptyText(noun);
      body.replaceChildren(empty);
      // 焦点が行にあったなら見出しへ。**body へ落とすと、次の Esc が一覧へ届かない**
      if (focusedKey) summary.focus();
      return;
    }
    const list = document.createElement("ul");
    list.style.cssText = "list-style:none;margin:0;padding:0;max-height:min(320px,50vh);overflow:auto;";
    for (const entry of entries) {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.pickKey = entry.key;
      button.textContent = entry.label;
      // **押す目標は 36px。**色は地図から借りたものだけ
      button.style.cssText =
        "display:block;width:100%;min-height:36px;padding:6px 4px;text-align:left;cursor:pointer;" +
        `background:none;border:0;border-top:1px solid ${colors.border};color:inherit;font:inherit;`;
      button.addEventListener("click", () => pick(entry, button));
      item.append(button);
      list.append(item);
    }
    body.replaceChildren(list);
    // **描き直しで焦点を落とさない。**地図が動くたびに作り直すので、同じ行へ戻す
    // 同じ行が見えなくなっていれば見出しへ
    if (!focusedKey) return;
    const again = list.querySelector(`[data-pick-key="${CSS.escape(focusedKey)}"]`);
    if (again instanceof HTMLElement) again.focus();
    else summary.focus();
  };

  /** @param {import("./pick.js").PickEntry} entry @param {HTMLElement} button */
  const pick = (entry, button) => {
    const opened = onPick(entry);
    if (!opened) return;
    popup = opened;
    opened.once?.("close", () => {
      if (popup === opened) popup = null;
      // **焦点を元の行へ戻す。**吹き出しの中で閉じると、焦点が頁の頭へ落ちる。
      // **閉じ終わってから見る。**携帯幅の下から出る面は、閉じた知らせのあとで外れるので、
      // その場で見ると焦点はまだ面の中にあり、戻し損ねた（手元で実際に・2026-12-17）
      // **行は名前で探し直す。**カードを収めるのに地図が動くと、一覧が描き直されて
      // 押した行そのものは外れている（携帯幅で実際に）
      setTimeout(() => {
        const active = document.activeElement;
        // **地図を押して閉じたときは奪わない。**地図や拡大の釦に焦点があるのは、
        // 人がそこへ移したから（そこで一覧を開くと、マウスの人の足元に一覧が出る）
        const lost = active === null || active === document.body || !active.isConnected;
        if (!lost) return;
        const row = button.isConnected ? button : body.querySelector(`[data-pick-key="${CSS.escape(entry.key)}"]`);
        if (row instanceof HTMLElement) row.focus();
        else summary.focus();
      }, 0);
    });
  };

  const onToggle = () => {
    if (box.open) render();
  };
  const onMove = () => {
    if (box.open) render();
  };
  const onKey = (/** @type {KeyboardEvent} */ event) => {
    if (event.key !== "Escape") return;
    // **吹き出しが先。**開いていれば、その部品が閉じる（2 つを 1 回の Esc で畳まない）。
    // マウスで開いた吹き出しも数える（一覧が開いたものだけ見ると、1 回で両方閉じた）
    if (popup?.isOpen?.() || map?.getContainer().querySelector(".maplibregl-popup")) return;
    if (!box.open) return;
    box.open = false;
    summary.focus();
  };

  box.addEventListener("toggle", onToggle);
  box.addEventListener("keydown", onKey);

  return {
    onAdd(target) {
      map = target;
      map.on("moveend", onMove);
      return box;
    },
    onRemove() {
      map?.off("moveend", onMove);
      map = null;
      box.remove();
    },
  };
}
