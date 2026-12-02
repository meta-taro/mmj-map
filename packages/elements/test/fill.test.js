import { describe, expect, it } from "vitest";

import { FILL_BADGE, FILL_DEFAULTS, buildFillSpec, legendItems, parseSteps } from "../src/fill.js";

/**
 * **面で塗るもの**（浸水深・地盤・震度・土砂災害の区域）。
 *
 * **色はこちらで作りません。**ハザードマップの配色は、国や自治体が決めた
 * 意味のある色です（浸水深の青、土砂の黄と赤）。**独自配色に置き換えると誤読を生みます**
 * ——`CLAUDE.md` の「外界が色を決めているものは、配色ルールの適用外」。
 *
 * だから `steps` は**置く側が渡す**もので、MMJ は**並べ替えて描くだけ**です。
 */
describe("parseSteps", () => {
  it("しきい値と色の組を読む", () => {
    expect(parseSteps("0.5:#cfe8ff,1:#8ec6ff,3:#3b82f6")).toEqual([
      { at: 0.5, color: "#cfe8ff" },
      { at: 1, color: "#8ec6ff" },
      { at: 3, color: "#3b82f6" },
    ]);
  });

  /** **小さい順に並べ直す。**MapLibre の step は昇順でないと落ちる */
  it("順番がばらばらでも、小さい順にする", () => {
    expect(parseSteps("3:#3b82f6,0.5:#cfe8ff").map((s) => s.at)).toEqual([0.5, 3]);
  });

  it("組になっていないものは飛ばす", () => {
    expect(parseSteps("0.5:#cfe8ff,こわれ,:#fff,1:")).toEqual([{ at: 0.5, color: "#cfe8ff" }]);
  });

  /**
   * **色として読めないものを通さない。**スタイルへそのまま渡る値なので、
   * `url(...)` のようなものを入れられる経路を作らない。
   */
  it("色に見えないものは落とす", () => {
    expect(parseSteps("1:url(https://example.com/a.png)")).toEqual([]);
    expect(parseSteps("1:red;background:blue")).toEqual([]);
  });

  it("色の名前と rgba() は通す", () => {
    expect(parseSteps("1:rebeccapurple").map((s) => s.color)).toEqual(["rebeccapurple"]);
    expect(parseSteps("1:rgba(0 40 90 / 60%)").map((s) => s.color)).toEqual(["rgba(0 40 90 / 60%)"]);
  });

  it("無ければ空", () => {
    expect(parseSteps("")).toEqual([]);
    expect(parseSteps(null)).toEqual([]);
  });
});

describe("buildFillSpec", () => {
  const steps = [
    { at: 0.5, color: "#cfe8ff" },
    { at: 3, color: "#3b82f6" },
  ];

  it("source と layer を組む", () => {
    const spec = buildFillSpec({ id: "f", src: "./flood.geojson", valueKey: "depth", steps });
    expect(spec.sourceId).toBe("f");
    expect(spec.source.type).toBe("geojson");
    expect(spec.source.data).toBe("./flood.geojson");
    expect(spec.layers[0].type).toBe("fill");
  });

  /**
   * **しきい値より下は塗らない。**「0.1m の浸水」を薄い青で塗ると、
   * **浸水していない場所と見分けがつかない**まま、色だけが付く。
   */
  it("最初のしきい値より下は透明", () => {
    const spec = buildFillSpec({ id: "f", src: "./a.geojson", valueKey: "depth", steps });
    const color = spec.layers[0].paint["fill-color"];
    expect(color[0]).toBe("step");
    expect(color[2]).toBe("transparent");
    expect(color.slice(3)).toEqual([0.5, "#cfe8ff", 3, "#3b82f6"]);
  });

  /** **文字で入っている値も数として読む**（媒体の書き出しは `"1.5"` のことがある） */
  it("値は数として読む", () => {
    const spec = buildFillSpec({ id: "f", src: "./a.geojson", valueKey: "depth", steps });
    expect(spec.layers[0].paint["fill-color"][1]).toEqual(["to-number", ["get", "depth"], -1]);
  });

  it("透かし具合は変えられる（既定あり）", () => {
    const spec = buildFillSpec({ id: "f", src: "./a.geojson", valueKey: "depth", steps });
    expect(spec.layers[0].paint["fill-opacity"]).toBe(FILL_DEFAULTS.opacity);
    const dense = buildFillSpec({ id: "f", src: "./a.geojson", valueKey: "depth", steps, opacity: 0.9 });
    expect(dense.layers[0].paint["fill-opacity"]).toBe(0.9);
  });

  /**
   * **出典と時点は、地図の中に出す。**持ち出された先では配布元の頁は付いて来ない。
   * 避難に関わる面では、**どこの・いつ時点のものかがその場で読めること**が要る。
   */
  it("出典は渡したときだけ付く", () => {
    const withIt = buildFillSpec({
      id: "f", src: "./a.geojson", valueKey: "depth", steps,
      attribution: "出典：○○市（○年○月時点）",
    });
    expect(withIt.source.attribution).toBe("出典：○○市（○年○月時点）");
    const without = buildFillSpec({ id: "f", src: "./a.geojson", valueKey: "depth", steps });
    expect(without.source.attribution).toBeUndefined();
  });

  it("**足りないものは例外にする**（黙って塗らない地図を出さない）", () => {
    expect(() => buildFillSpec({ id: "", src: "./a.geojson", valueKey: "d", steps })).toThrow();
    expect(() => buildFillSpec({ id: "f", src: "", valueKey: "d", steps })).toThrow();
    expect(() => buildFillSpec({ id: "f", src: "./a.geojson", valueKey: "", steps })).toThrow();
    expect(() => buildFillSpec({ id: "f", src: "./a.geojson", valueKey: "d", steps: [] })).toThrow();
  });
});

/**
 * **凡例が無い塗り分けは読めません。**色だけ出しても、
 * 「濃い青が何メートルか」は誰にも分かりません。
 */
describe("legendItems", () => {
  const steps = [
    { at: 0.5, color: "#cfe8ff" },
    { at: 1, color: "#8ec6ff" },
    { at: 3, color: "#3b82f6" },
  ];

  it("区間で読ませる。**最後は「以上」**", () => {
    expect(legendItems(steps)).toEqual([
      { label: "0.5 〜 1", color: "#cfe8ff" },
      { label: "1 〜 3", color: "#8ec6ff" },
      { label: "3 以上", color: "#3b82f6" },
    ]);
  });

  it("1 段しかなければ「以上」だけ", () => {
    expect(legendItems([{ at: 5, color: "#1e3a8a" }])).toEqual([{ label: "5 以上", color: "#1e3a8a" }]);
  });

  it("空なら空", () => {
    expect(legendItems([])).toEqual([]);
    expect(legendItems(/** @type {any} */ (null))).toEqual([]);
  });

  /**
   * **配達料のように、決まった金額で分かれる面は区間で読ませない。**
   * 「1000 〜 3000」と出すと、その間の金額があるように読めてしまう。
   */
  it("exact なら、値そのものを並べる（区間にしない）", () => {
    const fees = [
      { at: 1000, color: "#7cc4a4" },
      { at: 3000, color: "#e9a23b" },
    ];
    expect(legendItems(fees, { exact: true, unit: "円" })).toEqual([
      { label: "1,000円", color: "#7cc4a4" },
      { label: "3,000円", color: "#e9a23b" },
    ]);
  });

  it("単位は区間にも付く。桁は区切る", () => {
    expect(legendItems([{ at: 500, color: "#111" }, { at: 1500, color: "#222" }], { unit: "m" })).toEqual([
      { label: "500m 〜 1,500m", color: "#111" },
      { label: "1,500m 以上", color: "#222" },
    ]);
  });
});

/**
 * **決まった値で分かれる面**（配達料・交通費の区域）。
 * 区間（step）で塗ると、2000 円の区域が 1000 円の色で塗られる。**値が一致したものだけ塗る。**
 */
describe("buildFillSpec exact", () => {
  const fees = [
    { at: 1000, color: "#7cc4a4" },
    { at: 3000, color: "#e9a23b" },
  ];

  it("値が一致したものだけ塗り、ほかは透明", () => {
    const spec = buildFillSpec({ id: "d", src: "./d.geojson", valueKey: "fee", steps: fees, exact: true });
    expect(spec.layers[0].paint["fill-color"]).toEqual([
      "match",
      ["to-number", ["get", "fee"], -1],
      1000,
      "#7cc4a4",
      3000,
      "#e9a23b",
      "transparent",
    ]);
  });

  /** MapLibre の match は、同じ値が 2 度出ると式ごと落ちる（面が丸ごと消える） */
  it("同じ値が 2 度あれば、先のものだけ使う", () => {
    const twice = [...fees, { at: 1000, color: "#000000" }];
    const color = buildFillSpec({ id: "d", src: "./d.geojson", valueKey: "fee", steps: twice, exact: true })
      .layers[0].paint["fill-color"];
    expect(color.filter((/** @type {unknown} */ v) => v === 1000)).toHaveLength(1);
    expect(color[3]).toBe("#7cc4a4");
  });
});

/**
 * **区域の境に縁を引く**（配達区域・市区町村の境）。
 * 塗りは半透明なので、となりの区域と色が近いと**どこで変わるかが読めない**。
 */
describe("buildFillSpec outline", () => {
  const fees = [
    { at: 300, color: "#5fb98f" },
    { at: 600, color: "#e7b443" },
  ];
  const base = { id: "d", src: "./d.geojson", valueKey: "fee", steps: fees, exact: true };

  it("付けなければ、縁の線は描かない（これまでと同じ）", () => {
    expect(buildFillSpec(base).layers.map((layer) => layer.type)).toEqual(["fill"]);
  });

  it("値なしで付けると、塗りと同じ色で縁を描く（透かさない）", () => {
    const spec = buildFillSpec({ ...base, outline: "" });
    const line = spec.layers.find((layer) => layer.type === "line");
    expect(line.id).toBe("d-outline");
    expect(line.source).toBe("d");
    expect(line.paint["line-color"]).toEqual(spec.layers[0].paint["fill-color"]);
    expect(line.paint["line-opacity"]).toBe(1);
  });

  it("色を渡せば、その色で縁を描く", () => {
    const line = buildFillSpec({ ...base, outline: "#ffffff" }).layers.find((layer) => layer.type === "line");
    expect(line.paint["line-color"]).toBe("#ffffff");
  });

  it("色に見えないものは通さない", () => {
    expect(() => buildFillSpec({ ...base, outline: "url(x)" })).toThrow(/outline/);
  });

  it("名札があっても、縁は面だけに引く（名札の点に線を引かない）", () => {
    const zone = {
      type: "Feature",
      properties: { fee: 300, name: "大阪市 300円" },
      geometry: { type: "Polygon", coordinates: [[[135, 34], [135.1, 34], [135.1, 34.1], [135, 34]]] },
    };
    const spec = buildFillSpec({
      ...base,
      src: { type: "FeatureCollection", features: [zone] },
      labelKey: "name",
      outline: "",
    });
    expect(spec.layers.map((layer) => layer.type)).toEqual(["fill", "line", "symbol"]);
    const [fill, line] = spec.layers;
    expect(line.filter).toEqual(fill.filter);
  });
});

/** 金額を持つ区域（名札の試験用） @param {number} fee */
const feeZone = (fee) => ({
  type: "Feature",
  properties: { fee, name: `${fee}円` },
  geometry: { type: "Polygon", coordinates: [[[135, 34], [135.1, 34], [135.1, 34.1], [135, 34]]] },
});

/**
 * **金額の名札は、地名に埋もれさせない。**地図の地名と同じ色・同じ字で出すと、
 * 「大阪市 300円」が「豊中市」と同じ重さに見える。**区域の色の札**に載せる。
 */
describe("buildFillSpec の名札（札）", () => {
  const fees = [
    { at: 300, color: "#5fb98f" },
    { at: 600, color: "#e7b443" },
  ];
  const build = () =>
    buildFillSpec({
      id: "d",
      src: { type: "FeatureCollection", features: [feeZone(300), feeZone(600)] },
      valueKey: "fee",
      steps: fees,
      exact: true,
      labelKey: "name",
    });

  it("名札は区域の色の札に載る（色は塗りと同じ式）", () => {
    const spec = build();
    const label = spec.layers.find((layer) => layer.type === "symbol");
    expect(label.layout["icon-image"]).toBe(FILL_BADGE.imageId);
    expect(label.layout["icon-text-fit"]).toBe("both");
    expect(label.paint["icon-color"]).toEqual(spec.layers[0].paint["fill-color"]);
  });

  it("札の字は濃い色で、地名の字（明るい灰）と分かれる", () => {
    const label = build().layers.find((layer) => layer.type === "symbol");
    expect(label.paint["text-color"]).toBe(FILL_BADGE.textColor);
    expect(label.layout["text-size"]).toBeGreaterThan(13);
  });

  it("名札の点は、色を決める値を持つ（札の色が区域と合う）", () => {
    const points = build().source.data.features.filter((/** @type {any} */ f) => f.geometry.type === "Point");
    expect(points.map((/** @type {any} */ f) => f.properties.fee)).toEqual([300, 600]);
  });

  it("札の絵を 1 枚渡す（伸ばして使う・色は後から付ける）", () => {
    const [image] = build().images ?? [];
    expect(image?.id).toBe(FILL_BADGE.imageId);
    expect(image?.options.sdf).toBe(true);
    expect(image?.image.data).toHaveLength((image?.image.width ?? 0) * (image?.image.height ?? 0) * 4);
  });

  it("名札が無ければ、札の絵も渡さない", () => {
    expect(buildFillSpec({ id: "d", src: "./d.geojson", valueKey: "fee", steps: fees, exact: true }).images).toBeUndefined();
  });
});
