import { describe, expect, it } from "vitest";

import {
  anchorOf,
  barHeights,
  buildChartItems,
  describeItem,
  parseList,
  pieSlices,
  placeWithoutOverlap,
} from "../src/chart.js";

/**
 * **国や地域の上に置く小さなグラフ**（`<mmj-chart>`・#20）の判断。
 *
 * 地図を資料に使うときの「この国は女性が何割」「この県は何人」を、
 * 場所の上に直接描く。**数も色も導入する側が渡す**——ここは並べ方だけを決める。
 */

describe("parseList", () => {
  it("カンマで分け、前後の空白と空の項目を捨てる", () => {
    expect(parseList(" female, male ,, ")).toEqual(["female", "male"]);
  });

  it("無いときは空の並び", () => {
    expect(parseList(null)).toEqual([]);
    expect(parseList("")).toEqual([]);
  });
});

describe("anchorOf", () => {
  it("点はその場所", () => {
    expect(anchorOf({ type: "Feature", geometry: { type: "Point", coordinates: [139.7, 35.7] }, properties: {} })).toEqual([
      139.7, 35.7,
    ]);
  });

  it("位置の列が指定されていれば、形より先にそれを使う（国の代表点など）", () => {
    const feature = {
      type: "Feature",
      geometry: { type: "Polygon", coordinates: [square(0, 0, 10)] },
      properties: { LABEL_X: 3, LABEL_Y: 4 },
    };
    expect(anchorOf(feature, ["LABEL_X", "LABEL_Y"])).toEqual([3, 4]);
  });

  it("位置の列が数として読めなければ、形から求める", () => {
    const feature = {
      type: "Feature",
      geometry: { type: "Polygon", coordinates: [square(0, 0, 10)] },
      properties: { LABEL_X: "x", LABEL_Y: null },
    };
    expect(anchorOf(feature, ["LABEL_X", "LABEL_Y"])).toEqual([5, 5]);
  });

  it("面は、その重心", () => {
    const feature = { type: "Feature", geometry: { type: "Polygon", coordinates: [square(10, 20, 4)] }, properties: {} };
    expect(anchorOf(feature)).toEqual([12, 22]);
  });

  it("島の多い国は、いちばん大きい面の重心（小さい島の側へ引っ張られない）", () => {
    const feature = {
      type: "Feature",
      geometry: {
        type: "MultiPolygon",
        coordinates: [[square(100, 0, 1)], [square(0, 0, 10)], [square(-50, 0, 2)]],
      },
      properties: {},
    };
    expect(anchorOf(feature)).toEqual([5, 5]);
  });

  it("形が無い・読めないものは置かない（0,0 の海の上へ出さない）", () => {
    expect(anchorOf({ type: "Feature", geometry: null, properties: {} })).toBeUndefined();
    expect(anchorOf({ type: "Feature", geometry: { type: "LineString", coordinates: [] }, properties: {} })).toBeUndefined();
  });
});

describe("buildChartItems", () => {
  const collection = {
    type: "FeatureCollection",
    features: [
      point("日本", [139.7, 35.7], { female: 63, male: 60 }),
      point("ベトナム", [105.8, 21.0], { female: 50, male: 49 }),
      point("数の無い国", [10, 10], { female: null, male: "?" }),
      { type: "Feature", geometry: null, properties: { name: "場所の無い国", female: 1, male: 1 } },
    ],
  };
  const options = { keys: ["female", "male"], colors: ["#e66", "#66e"], labels: ["女性", "男性"], nameKey: "name" };

  it("1 つの形を 1 つのグラフにし、値・色・名前を並べる", () => {
    const items = buildChartItems(collection, options);
    expect(items[0]).toEqual({
      at: [139.7, 35.7],
      name: "日本",
      total: 123,
      values: [
        { key: "female", label: "女性", color: "#e66", value: 63 },
        { key: "male", label: "男性", color: "#66e", value: 60 },
      ],
    });
  });

  it("**数が 1 つも無いもの・場所が無いものは描かない**（0 の棒を描くと「0 人」と読まれる）", () => {
    const names = buildChartItems(collection, options).map((item) => item.name);
    expect(names).toEqual(["日本", "ベトナム"]);
  });

  it("一部だけ欠けた値は null のまま持つ（0 と取り違えない）", () => {
    const partial = { type: "FeatureCollection", features: [point("A", [0, 1], { female: 5 })] };
    const [item] = buildChartItems(partial, options);
    expect(item?.values.map((v) => v.value)).toEqual([5, null]);
    expect(item?.total).toBe(5);
  });

  it("重なりの順に使う合計は、正の値だけを足す（負の値で順が狂わない）", () => {
    const mixed = { type: "FeatureCollection", features: [point("A", [0, 1], { female: 5, male: -3 })] };
    expect(buildChartItems(mixed, options)[0]?.total).toBe(5);
  });

  it("名札が無ければ、値の名前をそのまま凡例に使う", () => {
    const [item] = buildChartItems(collection, { ...options, labels: [] });
    expect(item?.values.map((v) => v.label)).toEqual(["female", "male"]);
  });

  it("**色が足りなければ組まない**（MMJ は色を作らない）", () => {
    expect(() => buildChartItems(collection, { ...options, colors: ["#e66"] })).toThrow(/colors/);
  });

  it("値の名前が無ければ組まない", () => {
    expect(() => buildChartItems(collection, { ...options, keys: [] })).toThrow(/keys/);
  });

  it("数の文字列（CSV から来たもの）も数として読む", () => {
    const fromCsv = { type: "FeatureCollection", features: [point("A", [0, 1], { female: "1200", male: " 800 " })] };
    expect(buildChartItems(fromCsv, options)[0]?.total).toBe(2000);
  });
});

describe("barHeights", () => {
  it("**全部のグラフで同じ物差し**にする（国ごとに伸ばすと、小さい国が大きく見える）", () => {
    expect(barHeights([10, 5], 20, 40)).toEqual([20, 10]);
  });

  it("欠けた値は高さ 0 ではなく null（描かずに空ける）", () => {
    expect(barHeights([10, null], 10, 40)).toEqual([40, null]);
  });

  it("小さくても値があれば 1px は描く（有るのに見えないのは、無いのと区別できない）", () => {
    expect(barHeights([0.001], 1000, 40)).toEqual([1]);
  });

  it("0 は 0 のまま", () => {
    expect(barHeights([0], 10, 40)).toEqual([0]);
  });

  it("**物差しを超える値は、枠の高さで止める**（はみ出して切れると、上限ちょうどに見える）", () => {
    expect(barHeights([30], 20, 40)).toEqual([40]);
  });

  it("負の値と、物差しが 0 のときは描かない", () => {
    expect(barHeights([-3], 10, 40)).toEqual([null]);
    expect(barHeights([3], 0, 40)).toEqual([null]);
  });
});

describe("pieSlices", () => {
  it("値の割合で、12 時から時計回りに切る", () => {
    const slices = pieSlices([
      { color: "#e66", value: 3 },
      { color: "#66e", value: 1 },
    ]);
    expect(slices).toEqual([
      { color: "#e66", start: 0, end: 0.75 },
      { color: "#66e", start: 0.75, end: 1 },
    ]);
  });

  it("欠けた値・0・負の値は切らない", () => {
    const slices = pieSlices([
      { color: "a", value: null },
      { color: "b", value: 0 },
      { color: "c", value: -1 },
      { color: "d", value: 2 },
    ]);
    expect(slices).toEqual([{ color: "d", start: 0, end: 1 }]);
  });

  it("全部欠けていれば何も切らない", () => {
    expect(pieSlices([{ color: "a", value: null }])).toEqual([]);
  });
});

describe("placeWithoutOverlap", () => {
  it("**大きい順に置き、重なるものは隠す**（引いたとき、国のグラフが団子にならない）", () => {
    const shown = placeWithoutOverlap([
      { id: "small", x: 10, y: 10, width: 20, height: 20, priority: 1 },
      { id: "big", x: 15, y: 15, width: 20, height: 20, priority: 9 },
      { id: "far", x: 200, y: 10, width: 20, height: 20, priority: 0 },
    ]);
    expect([...shown].toSorted()).toEqual(["big", "far"]);
  });

  it("辺が触れているだけなら重なりではない", () => {
    const shown = placeWithoutOverlap([
      { id: "a", x: 0, y: 0, width: 10, height: 10, priority: 1 },
      { id: "b", x: 10, y: 0, width: 10, height: 10, priority: 1 },
    ]);
    expect(shown.size).toBe(2);
  });

  it("あいだを空ける幅を指定できる", () => {
    const shown = placeWithoutOverlap(
      [
        { id: "a", x: 0, y: 0, width: 10, height: 10, priority: 2 },
        { id: "b", x: 12, y: 0, width: 10, height: 10, priority: 1 },
      ],
      4,
    );
    expect([...shown]).toEqual(["a"]);
  });
});

describe("describeItem", () => {
  it("読み上げる文：名前と、凡例どおりの名前つきの値", () => {
    const [item] = buildChartItems(
      { type: "FeatureCollection", features: [point("日本", [0, 1], { female: 63_450_000, male: null })] },
      { keys: ["female", "male"], colors: ["a", "b"], labels: ["女性", "男性"], nameKey: "name" },
    );
    expect(describeItem(/** @type {any} */ (item), "人")).toBe("日本：女性 63,450,000 人、男性 データなし");
  });
});

/**
 * @param {number} x
 * @param {number} y
 * @param {number} size
 */
function square(x, y, size) {
  return [
    [x, y],
    [x + size, y],
    [x + size, y + size],
    [x, y + size],
    [x, y],
  ];
}

/**
 * @param {string} name
 * @param {number[]} coordinates
 * @param {Record<string, unknown>} values
 */
function point(name, coordinates, values) {
  return { type: "Feature", geometry: { type: "Point", coordinates }, properties: { name, ...values } };
}
