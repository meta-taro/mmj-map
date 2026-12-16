import { describe, expect, it } from "vitest";

import { fillTemplate, liftAbove, parseFrames, pickTemplates, stepFrame } from "../src/timeline.js";

/**
 * **年ごとの数を、時間で動かして見せる**（`<mmj-timeline>`・#21）の判断。
 *
 * 年を送ると、塗り分けとグラフが読む列（`co2_{time}` など）が切り替わる。
 * どの年を並べるか・次はどの年か・列の名前をどう作るかだけを、ここで決める。
 */

describe("parseFrames", () => {
  it("from・to・step から、並ぶ年を作る", () => {
    expect(parseFrames({ from: "1990", to: "2000", step: "5" })).toEqual(["1990", "1995", "2000"]);
  });

  it("step が無ければ 1 ずつ", () => {
    expect(parseFrames({ from: "2020", to: "2023" })).toEqual(["2020", "2021", "2022", "2023"]);
  });

  it("to まで割り切れなくても、to を最後に入れる（最後の年が見られないのは困る）", () => {
    expect(parseFrames({ from: "1990", to: "2023", step: "10" })).toEqual(["1990", "2000", "2010", "2020", "2023"]);
  });

  it("並びを直接書けば、そのまま使う（飛び飛びの年・年でない区切り）", () => {
    expect(parseFrames({ frames: "1990, 2000, 2010,2023" })).toEqual(["1990", "2000", "2010", "2023"]);
  });

  it("読めなければ空（動かせないものを動かそうとしない）", () => {
    expect(parseFrames({ from: "x", to: "2000" })).toEqual([]);
    expect(parseFrames({ from: "2000", to: "1990" })).toEqual([]);
    expect(parseFrames({ from: "1990", to: "2000", step: "0" })).toEqual([]);
    expect(parseFrames({})).toEqual([]);
  });

  it("**多すぎる並びは作らない**（1 年刻みで 1 万年、のような書き間違いで頁を止めない）", () => {
    expect(parseFrames({ from: "0", to: "100000" })).toEqual([]);
  });
});

describe("stepFrame", () => {
  const frames = ["1990", "2000", "2010"];

  it("次と前", () => {
    expect(stepFrame(frames, "2000", 1, false)).toBe("2010");
    expect(stepFrame(frames, "2000", -1, false)).toBe("1990");
  });

  it("端では止まる（loop でなければ）", () => {
    expect(stepFrame(frames, "2010", 1, false)).toBe("2010");
    expect(stepFrame(frames, "1990", -1, false)).toBe("1990");
  });

  it("loop なら頭へ戻る", () => {
    expect(stepFrame(frames, "2010", 1, true)).toBe("1990");
  });

  it("並びに無い値からは、頭から始める", () => {
    expect(stepFrame(frames, "1985", 1, false)).toBe("1990");
  });
});

describe("fillTemplate", () => {
  it("{time} を今の値で置き換える", () => {
    expect(fillTemplate("co2_{time}", "2023")).toBe("co2_2023");
    expect(fillTemplate("female_{time},male_{time}", "1990")).toBe("female_1990,male_1990");
  });

  it("{time} が無ければそのまま", () => {
    expect(fillTemplate("co2_2023", "1990")).toBe("co2_2023");
  });
});

describe("pickTemplates", () => {
  it("{time} を含む属性だけを拾う（置き手が「年で変わる」と書いた所だけ動かす）", () => {
    const picked = pickTemplates([
      { name: "value-key", value: "co2_{time}" },
      { name: "steps", value: "0:#fff,10:#f00" },
      { name: "keys", value: "female_{time},male_{time}" },
    ]);
    expect(Object.fromEntries(picked)).toEqual({ "value-key": "co2_{time}", keys: "female_{time},male_{time}" });
  });

  it("無ければ空", () => {
    expect(pickTemplates([{ name: "src", value: "a.geojson" }]).size).toBe(0);
  });
});

describe("liftAbove", () => {
  it("右下の帰属表示が横に重なるなら、その高さぶん上げる（狭い画面で出典が折れて左端まで届く）", () => {
    expect(liftAbove({ left: 10, right: 368 }, { left: 0, right: 390, height: 82 }, 4)).toBe(86);
  });

  it("横に重ならなければ上げない（広い画面）", () => {
    expect(liftAbove({ left: 10, right: 370 }, { left: 560, right: 1300, height: 20 }, 4)).toBe(0);
  });

  it("縁が触れるだけなら重なりではない", () => {
    expect(liftAbove({ left: 10, right: 370 }, { left: 370, right: 900, height: 20 }, 4)).toBe(0);
  });
});
