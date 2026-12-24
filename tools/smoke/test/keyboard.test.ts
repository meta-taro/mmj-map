import { describe, expect, it } from "vitest";

import { keyboardFindings } from "../src/keyboard.js";

describe("Tab だけで回れるか", () => {
  it("順に進めば指摘しない", () => {
    expect(keyboardFindings("route.html", 390, ["a#skip", "a.nav", "button#go", "body"])).toEqual([]);
  });

  it("同じ所に 3 回続けて止まったら、閉じ込めとして指摘する", () => {
    const found = keyboardFindings("route.html", 390, ["a#skip", "canvas", "canvas", "canvas", "canvas"]);
    expect(found).toHaveLength(1);
    expect(found[0]?.rule).toBe("keyboard");
    expect(found[0]?.detail).toContain("canvas");
  });

  it("2 回までなら閉じ込めではない（頁の最後で body に戻るなど）", () => {
    expect(keyboardFindings("route.html", 390, ["a#skip", "body", "body", "a#skip"])).toEqual([]);
  });

  it("どこにも届かなければ指摘する", () => {
    const found = keyboardFindings("route.html", 390, ["body", "body"]);
    expect(found[0]?.detail).toContain("届きません");
  });
});
