import { describe, expect, it } from "vitest";

import { cameraFor, cardWidth, keyAction, legendStartsOpen, readSlide, slideParagraphs, slidesCorner, stepSlide, swipeDirection } from "../src/slides.js";

/**
 * **地図を使ったスライド**（`<mmj-slides>`・#22）の判断。
 *
 * 1 枚ごとに「どこを・どの縮尺で・何年を」と見出しを持ち、送ると地図が動いて年が替わる。
 * 何枚目へ行くか・どのキーで送るか・指で払ったか・地図をどう動かすかだけを、ここで決める。
 */

describe("readSlide", () => {
  it("場所・縮尺・年・見出しを読む", () => {
    expect(readSlide({ center: "139.7, 35.7", zoom: "4", time: "1990", heading: "日本" })).toEqual({
      center: [139.7, 35.7],
      zoom: 4,
      time: "1990",
      heading: "日本",
    });
  });

  it("書いていない所は持たない（前の 1 枚のまま動かさない）", () => {
    expect(readSlide({ heading: "まとめ" })).toEqual({ heading: "まとめ" });
  });

  it("読めない場所・縮尺は捨てる（変な所へ飛ばない）", () => {
    expect(readSlide({ center: "x,35", zoom: "abc" })).toEqual({ heading: "" });
    expect(readSlide({ center: "200,35" })).toEqual({ heading: "" });
    expect(readSlide({ center: "139,95" })).toEqual({ heading: "" });
  });
});

describe("stepSlide", () => {
  it("次と前", () => {
    expect(stepSlide(5, 1, 1)).toBe(2);
    expect(stepSlide(5, 1, -1)).toBe(0);
  });

  it("端では止まる（最後で押しても頭へ戻らない。発表の途中で最初の 1 枚が出ると困る）", () => {
    expect(stepSlide(5, 4, 1)).toBe(4);
    expect(stepSlide(5, 0, -1)).toBe(0);
  });
});

describe("keyAction", () => {
  it("右・下・PageDown・空白は次（発表用のリモコンは PageDown を送る）", () => {
    for (const key of ["ArrowRight", "ArrowDown", "PageDown", " "]) expect(keyAction(key)).toEqual({ step: 1 });
  });

  it("左・上・PageUp は前", () => {
    for (const key of ["ArrowLeft", "ArrowUp", "PageUp"]) expect(keyAction(key)).toEqual({ step: -1 });
  });

  it("Home・End は最初と最後", () => {
    expect(keyAction("Home")).toEqual({ to: "first" });
    expect(keyAction("End")).toEqual({ to: "last" });
  });

  it("ほかのキーは使わない（Tab や文字を奪わない）", () => {
    expect(keyAction("Tab")).toBeNull();
    expect(keyAction("a")).toBeNull();
  });
});

describe("swipeDirection", () => {
  it("左へ払えば次、右へ払えば前", () => {
    expect(swipeDirection(-80, 5, 40)).toBe(1);
    expect(swipeDirection(80, -5, 40)).toBe(-1);
  });

  it("短い動き・縦の動きは送らない（読むためのスクロールと取り違えない）", () => {
    expect(swipeDirection(-20, 0, 40)).toBe(0);
    expect(swipeDirection(-60, 90, 40)).toBe(0);
  });
});

describe("cameraFor", () => {
  it("書いてある場所と縮尺へ動く", () => {
    expect(cameraFor({ center: [10, 20], zoom: 3, heading: "" }, false)).toEqual({ center: [10, 20], zoom: 3, duration: 1500 });
  });

  it("動きを減らす設定の人には、飛ばずにその場で切り替える", () => {
    expect(cameraFor({ center: [10, 20], zoom: 3, heading: "" }, true)).toEqual({ center: [10, 20], zoom: 3, duration: 0 });
  });

  it("場所も縮尺も無ければ動かない", () => {
    expect(cameraFor({ heading: "" }, false)).toBeNull();
  });
});

describe("slidesCorner", () => {
  it("広い地図では右上（左は凡例と操作盤が使う。縦に積むと短い地図で重なる）", () => {
    expect(slidesCorner(1300)).toBe("top-right");
  });

  it("狭い地図では左下（右上に置くと、左上の凡例と横で重なる）", () => {
    expect(slidesCorner(390)).toBe("bottom-left");
  });
});

describe("slideParagraphs", () => {
  it("空行で段落に分ける", () => {
    expect(slideParagraphs("一つ目。\n\n  二つ目。")).toEqual(["一つ目。", "二つ目。"]);
  });

  it("日本語の行の折り返しには空白を入れない（「でした。 次が」にしない）", () => {
    expect(slideParagraphs("でした。\n        次がロシア")).toEqual(["でした。次がロシア"]);
  });

  it("英語の行の折り返しは空白 1 つにする（語がくっつかない）", () => {
    expect(slideParagraphs("World Bank\n   indicators")).toEqual(["World Bank indicators"]);
  });
});

describe("legendStartsOpen", () => {
  it("地図が高ければ、凡例を開いて始める", () => {
    expect(legendStartsOpen(700)).toBe(true);
  });

  it("地図が低ければ、見出しだけに畳んで始める（凡例と操作盤と札が重なって読めなくなる）", () => {
    expect(legendStartsOpen(480)).toBe(false);
  });
});

describe("cardWidth", () => {
  it("広い地図では 340px", () => {
    expect(cardWidth(1300)).toBe(340);
  });

  it("狭い地図では、右の操作の列（拡大・全画面の釦）にかからない幅にする", () => {
    expect(cardWidth(390)).toBe(320);
  });
});
