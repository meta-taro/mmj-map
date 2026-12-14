/**
 * `<mmj-track>` の操作盤。再生・一時停止、好きな時刻へ飛ぶつまみ、速く・遅く、経った時間と速さ。
 * **判断は `track.js`（純粋関数）。**ここは並べて、押されたことを伝えるだけ。
 *
 * - **キーボードで全部できる。**釦は Tab で届いて Enter・空白で押せる。つまみは矢印で動く
 * - **押す目標は 36px 以上**（指で押せる大きさ）
 */
import { formatClock } from "./track.js";

/** つまみの 1 目盛り（ms）。矢印 1 回で 1 秒動く */
const SLIDER_STEP = 1000;

/**
 * @param {string} text @param {string} label
 */
function button(text, label) {
  const element = document.createElement("button");
  element.type = "button";
  element.textContent = text;
  element.setAttribute("aria-label", label);
  // **MapLibre の釦の作りを打ち消す。**操作盤の中の釦は 29px の四角で縦に積まれ、
  // 上に線が引かれる（`.maplibregl-ctrl-group button`）。そのままだと 1 行に並ばない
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

/** 操作盤の 1 段 */
function row() {
  const element = document.createElement("div");
  Object.assign(element.style, { display: "flex", alignItems: "center", gap: "6px" });
  return element;
}

/**
 * 操作盤を組む。返す `control` を `map.addControl` に渡す。
 *
 * @param {{
 *   duration: number, speed: number,
 *   onToggle: () => void, onSeek: (elapsed: number) => void, onSpeed: (step: 1 | -1) => void,
 * }} input
 */
export function createPlayer({ duration, speed, onToggle, onSeek, onSpeed }) {
  const box = document.createElement("div");
  box.className = "maplibregl-ctrl maplibregl-ctrl-group mmj-track-player";
  Object.assign(box.style, {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    padding: "6px",
    width: "min(360px, calc(100vw - 32px))",
    boxSizing: "border-box",
    fontSize: "13px",
    lineHeight: "1.4",
  });

  const toggle = button("▶", "再生");
  toggle.setAttribute("aria-pressed", "false");

  const slider = document.createElement("input");
  slider.type = "range";
  slider.min = "0";
  // **目盛りの倍数へ切り上げる。**長さが 5.5 秒なら max も 5.5 秒にすると、つまみは 5 秒の目盛りで止まり終わりへ届かない
  // （レビューの指摘）。はみ出したぶんは部品の側で終わりに丸める
  slider.max = String(Math.max(0, Math.ceil(duration / SLIDER_STEP) * SLIDER_STEP));
  slider.step = String(SLIDER_STEP);
  slider.value = "0";
  slider.setAttribute("aria-label", "再生する時刻");
  Object.assign(slider.style, { flex: "1 1 140px", minHeight: "36px", margin: "0", cursor: "pointer" });

  const clock = document.createElement("span");
  Object.assign(clock.style, { fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" });

  const slower = button("−", "遅く");
  const rate = document.createElement("span");
  Object.assign(rate.style, { minWidth: "3.5em", textAlign: "center", fontVariantNumeric: "tabular-nums" });
  const faster = button("+", "速く");

  const pace = document.createElement("span");
  Object.assign(pace.style, { marginLeft: "auto", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" });

  // 2 段に分ける。上は「いつ」（再生・つまみ・時刻）、下は「どう流すか」（速さ）
  const when = row();
  when.append(toggle, slider, clock);
  const how = row();
  how.append(slower, rate, faster, pace);
  box.append(when, how);

  toggle.addEventListener("click", onToggle);
  slider.addEventListener("input", () => onSeek(Number(slider.value)));
  slower.addEventListener("click", () => onSpeed(-1));
  faster.addEventListener("click", () => onSpeed(1));

  const total = formatClock(duration);
  const player = {
    control: { onAdd: () => box, onRemove: () => box.remove() },

    /** @param {boolean} playing */
    setPlaying(playing) {
      toggle.textContent = playing ? "❚❚" : "▶";
      toggle.setAttribute("aria-label", playing ? "一時停止" : "再生");
      toggle.setAttribute("aria-pressed", String(playing));
    },

    /** @param {number} elapsed @param {number} kmh */
    setTime(elapsed, kmh) {
      slider.value = String(Math.round(elapsed));
      clock.textContent = `${formatClock(elapsed)} / ${total}`;
      pace.textContent = `${kmh.toFixed(1)} km/h`;
    },

    /** @param {number} value */
    setSpeed(value) {
      rate.textContent = `×${value}`;
      rate.setAttribute("aria-label", `${value} 倍で再生`);
    },
  };
  player.setSpeed(speed);
  player.setTime(0, 0);
  return player;
}
