import { describe, expect, it } from "vitest";
import { arrowImage, inkOn, numberStops, retraces, sideOffset } from "../src/route-marks.js";
import { routeTrack } from "../src/follow.js";

/**
 * 道案内の線に「向き」「順番」「重なりのずらし」を足す判断。
 *
 * 導入先から「出発・到着・向きが一目で分からない」「行って戻る区間が 1 本に見える」
 * と指摘を受けて入れた（2026-12-21）。名札（`ends`）と角の吹き出し（`steps`）は
 * 出ていたが、**線そのものに向きが無かった。**
 */

/** @param {[number, number][]} coordinates */
const line = (coordinates) => ({
  type: "FeatureCollection",
  features: [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates } }],
});

describe("retraces（同じ道を逆向きに戻る区間があるか）", () => {
  it("まっすぐ行くだけの線は戻らない", () => {
    expect(retraces(line([[135.5, 34.7], [135.501, 34.7], [135.502, 34.701]]))).toBe(false);
  });

  it("**行って同じ道を戻る線**は戻る（1 本に重なって見える形）", () => {
    expect(retraces(line([[135.5, 34.7], [135.502, 34.7], [135.501, 34.7], [135.501, 34.701]]))).toBe(true);
  });

  it("その場で折り返す（隣の辺どうし）も戻る", () => {
    expect(retraces(line([[135.5, 34.7], [135.502, 34.7], [135.5, 34.7]]))).toBe(true);
  });

  it("**同じ向きにもう一度通る**のは数えない（ずらしても同じ側へ寄り、分かれない）", () => {
    // ロの字を 1 周半: 最初の辺を同じ向きでもう一度通る
    const loop = [[135.5, 34.7], [135.502, 34.7], [135.502, 34.702], [135.5, 34.702], [135.5, 34.7], [135.502, 34.7]];
    expect(retraces(line(/** @type {[number, number][]} */ (loop)))).toBe(false);
  });

  it("**並んだ別の道**（15m 離れた平行の道を戻る）は戻らない", () => {
    // 緯度 0.000135 度 ≒ 15m
    expect(retraces(line([[135.5, 34.7], [135.502, 34.7], [135.502, 34.700135], [135.5, 34.700135]]))).toBe(false);
  });

  it("壊れたデータでも落ちない", () => {
    expect(retraces(null)).toBe(false);
    expect(retraces({ type: "FeatureCollection", features: [] })).toBe(false);
  });
});

describe("sideOffset（線をずらす幅）", () => {
  it("属性があれば、その値（**負で左へ**・0 でずらさない）", () => {
    expect(sideOffset({ attribute: "4", width: 6, retraced: false })).toBe(4);
    expect(sideOffset({ attribute: "-5", width: 6, retraced: true })).toBe(-5);
    expect(sideOffset({ attribute: "0", width: 6, retraced: true })).toBe(0);
  });

  it("**属性が無く、戻る区間があれば、縁取りの半分だけ右へ**（行きと帰りが縁で接して並ぶ）", () => {
    expect(sideOffset({ attribute: null, width: 6, retraced: true })).toBe(5);
  });

  it("属性が無く、戻らなければずらさない（**いままでの線のまま**）", () => {
    expect(sideOffset({ attribute: null, width: 6, retraced: false })).toBe(0);
  });

  it("読めない値は、属性が無いのと同じ", () => {
    expect(sideOffset({ attribute: "abc", width: 6, retraced: true })).toBe(5);
  });
});

describe("arrowImage（線の上に並べる矢印）", () => {
  const image = arrowImage({ size: 10, color: "#ffffff", pixelRatio: 2 });

  it("MapLibre の addImage にそのまま渡せる形", () => {
    expect(image.width).toBe(20);
    expect(image.height).toBe(20);
    expect(image.data.length).toBe(20 * 20 * 4);
  });

  /** @param {number} x @param {number} y */
  const alpha = (x, y) => image.data[(y * image.width + x) * 4 + 3] ?? 0;

  it("**右（線の進む向き）を指す**：先は右の真ん中、左上と左下は空", () => {
    expect(alpha(13, 10)).toBeGreaterThan(200); // 先のあたり
    expect(alpha(1, 1)).toBe(0);
    expect(alpha(1, 18)).toBe(0);
    expect(alpha(19, 10)).toBe(0); // 先の外
  });

  it("上下で対称（向きが斜めに見えない）", () => {
    for (let x = 0; x < 20; x += 1) expect(alpha(x, 4)).toBe(alpha(x, 15));
  });

  it("渡した色で塗る", () => {
    const i = (10 * 20 + 13) * 4;
    expect([image.data[i], image.data[i + 1], image.data[i + 2]]).toEqual([255, 255, 255]);
  });
});

describe("arrowImage の縁（線の色）", () => {
  // 暗い矢印だけだと、線からはみ出した所が暗い縁取りに溶け、切れ込みにしか見えなかった
  const image = arrowImage({ size: 20, color: "#111418", rim: "#3fb1ce" });
  /** @param {number} x @param {number} y */
  const rgba = (x, y) => Array.from(image.data.subarray((y * 20 + x) * 4, (y * 20 + x) * 4 + 4));

  it("中は矢印の色、そのすぐ外は線の色の縁", () => {
    expect(rgba(11, 10)).toEqual([17, 20, 24, 255]);
    // 先の右の外側（矢印の外・縁の内）
    expect(rgba(16, 10).slice(0, 3)).toEqual([63, 177, 206]);
    expect(rgba(16, 10)[3]).toBeGreaterThan(0);
  });

  it("縁の外は空（四角く塗らない）", () => {
    expect(rgba(0, 0)[3]).toBe(0);
    expect(rgba(19, 19)[3]).toBe(0);
  });
});

describe("inkOn（線や丸の上に置く印の色）", () => {
  it("明るい色の上は暗く、暗い色の上は白", () => {
    expect(inkOn("#3FB1CE")).toBe("#111418");
    expect(inkOn("#1B1F24")).toBe("#FFFFFF");
    expect(inkOn("#E4572E")).toBe("#111418");
  });

  it("**対比の大きいほう**を取る（文字の番号にも使うため）", () => {
    // 中くらいの明るさ。白は 4.2、暗いほうは 4.6
    expect(inkOn("#7A7A7A")).toBe("#111418");
  });

  it("読めない色は白（既定の地図の線は暗い縁取りの上にある）", () => {
    expect(inkOn("red")).toBe("#FFFFFF");
  });
});

/** @param {number} lng @param {number} lat @param {string} text */
const step = (lng, lat, text) => ({ lngLat: /** @type {[number, number]} */ ([lng, lat]), text, image: null });

describe("numberStops（角の案内に、歩く順の番号を振る）", () => {
  const track = /** @type {NonNullable<ReturnType<typeof routeTrack>>} */ (
    routeTrack(line([[135.5, 34.7], [135.502, 34.7], [135.502, 34.702]]))
  );

  it("**渡した順ではなく、線の上の順**（書いた案内と自動の案内が混ざっても 1, 2, 3）", () => {
    const stops = numberStops(track, [step(135.502, 34.701, "書いた")], [step(135.5005, 34.7, "a"), step(135.502, 34.7, "b")]);
    expect(stops.map((s) => [s.texts[0], s.numbers])).toEqual([["a", [1]], ["b", [2]], ["書いた", [3]]]);
  });

  it("**行って戻る線で、同じ角に 2 度来たら 1 つの丸に「1・3」**（重ねると下の番号が読めない）", () => {
    // 東へ → 角で南へ曲がり → 同じ道を戻って角へ → 東へ
    const spur = /** @type {NonNullable<ReturnType<typeof routeTrack>>} */ (
      routeTrack(line([[135.5, 34.7], [135.502, 34.7], [135.502, 34.699], [135.502, 34.7], [135.504, 34.7]]))
    );
    const auto = [step(135.502, 34.7, "右へ"), step(135.502, 34.699, "戻る"), step(135.502, 34.7, "右へ（2 度目）")];
    const stops = numberStops(spur, [], auto);
    expect(stops.map((s) => [s.numbers, s.texts])).toEqual([
      [[1, 3], ["右へ", "右へ（2 度目）"]],
      [[2], ["戻る"]],
    ]);
  });

  it("線が無ければ渡した順", () => {
    const stops = numberStops(null, [step(0, 0, "a")], [step(1, 1, "b")]);
    expect(stops.map((s) => s.numbers)).toEqual([[1], [2]]);
  });
});
