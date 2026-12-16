/**
 * 左下の操作盤（`<mmj-timeline>`・`<mmj-slides>`・縮尺）を、右下の帰属表示の上へ浮かせる。
 *
 * **狭い画面では、出典が折れて左端まで届き、操作盤の釦を隠した**（390px で手元で実際に隠れた）。
 * 1 つの箱だけ上げると、同じ角に積んだほかの箱が隠れたままになるので、**角ごと上げる**。
 * どれだけ上げるかの判断は `timeline.js` の `liftAbove`。
 */
import { liftAbove } from "./timeline.js";

/** 帰属表示との間（px） */
const GAP = 4;

/** @type {WeakMap<HTMLElement, { users: number, lift: () => void, stop: () => void }>} */
const lifted = new WeakMap();

/**
 * 左下の角を浮かせ始める。**同じ地図で何度呼んでも、見張りは 1 つ。**
 * 操作盤を足したあとに呼ぶ（足した箱の幅で測り直す）。返す関数で、呼んだぶんを外す。
 *
 * @param {any} map
 * @returns {() => void}
 */
export function liftBottomLeft(map) {
  const container = /** @type {HTMLElement} */ (map.getContainer());
  const known = lifted.get(container);
  if (known) {
    known.users += 1;
    known.lift();
    return release(container);
  }
  const left = /** @type {HTMLElement | null} */ (container.querySelector(".maplibregl-ctrl-bottom-left"));
  const right = /** @type {HTMLElement | null} */ (container.querySelector(".maplibregl-ctrl-bottom-right"));
  if (!left || !right) return () => {};

  const lift = () => {
    // 測る前に戻す（上げたまま測ると、上げたぶんが積み重なる）
    left.style.paddingBottom = "";
    const panel = left.getBoundingClientRect();
    const corner = right.getBoundingClientRect();
    const height = liftAbove(panel, { left: corner.left, right: corner.right, height: corner.height }, GAP);
    if (height > 0) left.style.paddingBottom = `${height}px`;
  };
  lift();
  // **左の角そのものは見張らない。**上げると左の角の大きさが変わり、見張りが自分を呼び続ける
  const observer = typeof ResizeObserver === "function" ? new ResizeObserver(lift) : null;
  observer?.observe(right);
  observer?.observe(container);
  lifted.set(container, {
    users: 1,
    lift,
    stop: () => {
      observer?.disconnect();
      left.style.paddingBottom = "";
    },
  });
  return release(container);
}

/** @param {HTMLElement} container */
function release(container) {
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const known = lifted.get(container);
    if (!known) return;
    known.users -= 1;
    if (known.users > 0) return void known.lift();
    known.stop();
    lifted.delete(container);
  };
}
