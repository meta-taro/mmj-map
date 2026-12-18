import { describe, expect, it } from "vitest";

import { autoplays, reducesMotion } from "../src/motion.js";

/**
 * **動きを減らす設定**（OS の「視差効果を減らす」など）を守るかどうかの判断。
 *
 * 地図の寄せ（`easeTo`・`flyTo`）は MapLibre が自分で止める。
 * ここで決めるのは、MMJ が自分で始める動き——**勝手に始まる再生**だけ。
 */

/** @param {boolean} reduce */
const media = (reduce) => (/** @type {string} */ query) => ({ matches: reduce && query === "(prefers-reduced-motion: reduce)" });

/** @param {boolean} has */
const element = (has) => ({ hasAttribute: (/** @type {string} */ name) => has && name === "autoplay" });

describe("reducesMotion", () => {
  it("設定が入っていれば true", () => {
    expect(reducesMotion(media(true))).toBe(true);
    expect(reducesMotion(media(false))).toBe(false);
  });

  it("matchMedia が無い所（試験・古い環境）では減らさない", () => {
    expect(reducesMotion(undefined)).toBe(false);
  });
});

describe("autoplays", () => {
  it("autoplay があっても、動きを減らす設定なら勝手に始めない", () => {
    expect(autoplays(element(true), media(true))).toBe(false);
  });

  it("設定が無ければ autoplay どおり", () => {
    expect(autoplays(element(true), media(false))).toBe(true);
    expect(autoplays(element(false), media(false))).toBe(false);
  });
});

describe("カードの面の伸び縮み", () => {
  it("動きを減らす設定では、横から出る面も含めて止める", async () => {
    const { buildCardStyle } = await import("../src/card-dom.js");
    const css = buildCardStyle({ background: "#000", text: "#fff", border: "#333" }, "x");
    const block = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    // **横から出る面は .mmj-card-sheet.mmj-card-sheet-side で transition を持つ**ので、
    // 同じ強さの選び方で打ち消さないと効かない
    expect(block).toMatch(/^@media \(prefers-reduced-motion: reduce\)\{[^}]*\.mmj-card-sheet\.mmj-card-sheet-side\{transition:none;\}\}/);
  });
});
