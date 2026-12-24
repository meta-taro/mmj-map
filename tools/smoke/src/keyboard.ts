/**
 * **Tab だけで回れるか**を見る。頁に本物の Tab を送り、焦点が移った先を順に記録して判定する。
 *
 * 地図の canvas・横に流れる帯・部品の影（shadow DOM）の中で焦点が止まると、
 * キーボードの人はそこから出られない（WCAG 2.1.2 キーボードの閉じ込め）。
 */
import type { Finding } from "./checks.js";

/** 1 頁に送る Tab の数。頁の操作の数より多ければ、最後に頁の頭へ戻るところまで見られる */
export const TAB_PRESSES = 40;

/** 同じ所に、これだけ続けて止まったら閉じ込めとみなす */
const TRAPPED = 3;

/** 頁の中で、いま焦点のある物を 1 行で表す式（部品の影の中まで辿る） */
export const ACTIVE_EXPRESSION = `(() => {
  let el = document.activeElement;
  while (el && el.shadowRoot && el.shadowRoot.activeElement) el = el.shadowRoot.activeElement;
  if (!el) return "none";
  const id = el.id ? "#" + el.id : "";
  const cls = typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : "";
  const name = (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 20);
  // 同じ名前の物が並ぶこと（地図の印など）があるので、画面の上の位置も添えて別の物と見分ける
  const box = el.getBoundingClientRect();
  return el.tagName.toLowerCase() + id + cls + (name ? "「" + name + "」" : "") + "@" + Math.round(box.x) + "," + Math.round(box.y);
})()`;

/** 焦点がどこにも無い（頁の頭の body に戻った・何も無い） */
const nowhere = (item: string) => item === "none" || item === "body" || item.startsWith("body@");

/**
 * @param visited Tab を押すたびに焦点があった物（ACTIVE_EXPRESSION の値）
 */
export function keyboardFindings(page: string, width: number, visited: readonly string[]): Finding[] {
  const where = `${page} @${width}`;
  if (!visited.some((item) => !nowhere(item))) {
    return [{ rule: "keyboard", detail: `${where}: Tab でどこにも届きません` }];
  }
  let run = 1;
  for (let index = 1; index < visited.length; index++) {
    run = visited[index] === visited[index - 1] ? run + 1 : 1;
    const item = visited[index] ?? "";
    if (run >= TRAPPED && !nowhere(item)) {
      return [{ rule: "keyboard", detail: `${where}: Tab を押しても ${item} から出られません（${TRAPPED} 回続けて止まった）` }];
    }
  }
  return [];
}
