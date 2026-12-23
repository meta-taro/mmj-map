import { describe, expect, it } from "vitest";

import { compassHeading, headingOfStep, readHeadings, turnBetween, turnWord, wayKey } from "../src/floor-heading.js";

describe("readHeadings（施設が道ごとに渡す、実際の向き）", () => {
  it("「点 > 点」の鍵と、北から右回りの度を読む", () => {
    const headings = readHeadings({ version: 1, ways: { "station>turn-1": 90, "turn-1>cafe": 0 } });
    expect(headings?.get("station>turn-1")).toBe(90);
    expect(headings?.get("turn-1>cafe")).toBe(0);
  });

  it("360 度より大きい・負の値は 0〜360 に直す", () => {
    const headings = readHeadings({ version: 1, ways: { "a>b": 450, "b>c": -90 } });
    expect(headings?.get("a>b")).toBe(90);
    expect(headings?.get("b>c")).toBe(270);
  });

  it("数でない値は捨て、ほかは読む", () => {
    const headings = readHeadings({ version: 1, ways: { "a>b": "東", "b>c": 180 } });
    expect(headings?.has("a>b")).toBe(false);
    expect(headings?.get("b>c")).toBe(180);
  });

  it("**読めないもの（版違い・ways 無し）は null**", () => {
    expect(readHeadings({ version: 2, ways: {} })).toBeNull();
    expect(readHeadings({ version: 1 })).toBeNull();
    expect(readHeadings(null)).toBeNull();
  });
});

describe("headingOfStep", () => {
  const headings = new Map([["station>turn-1", 90]]);

  it("手順が始まる道の向きを引く", () => {
    expect(headingOfStep({ way: { from: "station", to: "turn-1" } }, headings)).toBe(90);
    expect(wayKey({ from: "station", to: "turn-1" })).toBe("station>turn-1");
  });

  it("**向きの無い道（エレベーターなど）は null**（矢印を出さない）", () => {
    expect(headingOfStep({ way: { from: "ev-1", to: "ev-2" } }, headings)).toBeNull();
  });
});

describe("compassHeading（端末の背面のカメラが向いている方角）", () => {
  it("iPhone は webkitCompassHeading をそのまま使う", () => {
    expect(compassHeading({ webkitCompassHeading: 123, alpha: 0, beta: 90, gamma: 0, absolute: false })).toBe(123);
  });

  it("立てて持ち、北を向いていれば 0", () => {
    expect(compassHeading({ alpha: 0, beta: 90, gamma: 0, absolute: true })).toBeCloseTo(0);
  });

  it("**alpha は左回りなので、alpha 90 は西（270）**", () => {
    expect(compassHeading({ alpha: 90, beta: 90, gamma: 0, absolute: true })).toBeCloseTo(270);
    expect(compassHeading({ alpha: 270, beta: 90, gamma: 0, absolute: true })).toBeCloseTo(90);
  });

  it("寝かせて持つと背面は床を向くので、端末の上の辺の向きを使う", () => {
    expect(compassHeading({ alpha: 90, beta: 0, gamma: 0, absolute: true })).toBeCloseTo(270);
  });

  it("寝かせて上の辺を少し下げても、逆（180° 先）にならない", () => {
    // 背面は少しだけ手前（下の辺の側）を向く。背面で決めると 150 になる
    expect(compassHeading({ alpha: 30, beta: -4, gamma: 0, absolute: true })).toBeCloseTo(330);
    expect(compassHeading({ alpha: 30, beta: 4, gamma: 0, absolute: true })).toBeCloseTo(330);
  });

  it("**北を基準にしていない値（absolute が false）や、値が無いときは null**", () => {
    expect(compassHeading({ alpha: 90, beta: 90, gamma: 0, absolute: false })).toBeNull();
    expect(compassHeading({ alpha: null, beta: null, gamma: null, absolute: true })).toBeNull();
  });
});

describe("turnBetween と turnWord（進む向きを、いま向いている向きから見る）", () => {
  it("-180 より大きく 180 以下で返す（右がプラス）", () => {
    expect(turnBetween(90, 0)).toBe(90);
    expect(turnBetween(0, 90)).toBe(-90);
    expect(turnBetween(10, 350)).toBe(20);
    expect(turnBetween(180, 0)).toBe(180);
  });

  it("ことばにする（画面を読み上げる人と、方角が取れない端末のため）", () => {
    expect(turnWord(0)).toBe("まっすぐ前");
    expect(turnWord(20)).toBe("まっすぐ前");
    expect(turnWord(21)).toBe("右へ");
    expect(turnWord(-90)).toBe("左へ");
    expect(turnWord(150)).toBe("右へ");
    expect(turnWord(151)).toBe("うしろへ");
    expect(turnWord(-170)).toBe("うしろへ");
  });
});
