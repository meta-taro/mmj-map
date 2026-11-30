import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * 川の名前は**川に沿わせて**置く。
 *
 * タイルの川は 1 本の線ではなく、橋や合流で切れた何本もの線で入っている
 * （大阪 z12 の 1 枚で「正蓮寺川」が 5 本・2026-11-30 に実測）。
 * 点として置くと、切れ端ごとに名前が出て、同じ川の名前が画面に何度も並ぶ。
 *
 * 名前の付いた水は「線（川・運河）」か「点（琵琶湖・伊勢湾）」だけで、名前の付いた面は無かった。
 * だから線と点で層を分ける。点はいままでどおり、線は線に沿わせる。
 */
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const STYLES = ["dark", "light", "ink", "sand", "neon", "candy"].map((n) => `modern-${n}`);

type Layer = { id: string; type: string; minzoom?: number; filter: unknown[]; layout: Record<string, unknown> };

function layersOf(name: string): Layer[] {
  return (JSON.parse(readFileSync(resolve(repoRoot, `styles/${name}.json`), "utf8")) as { layers: Layer[] }).layers;
}

function layer(name: string, id: string): Layer {
  const found = layersOf(name).find((l) => l.id === id);
  if (!found) throw new Error(`${name} に ${id} がありません`);
  return found;
}

const LINES = ["in", ["geometry-type"], ["literal", ["LineString", "MultiLineString"]]];
const POINTS = ["in", ["geometry-type"], ["literal", ["Point", "MultiPoint"]]];

describe("川・湖の名前", () => {
  const point = layer("modern-dark", "label-water");
  const line = layer("modern-dark", "label-waterway");

  it("puts river names along the river, not once per piece of it", () => {
    expect(line.layout["symbol-placement"]).toBe("line");
    expect(line.filter).toContainEqual(LINES);
  });

  it("spaces repeats of the same river far apart", () => {
    expect(line.layout["symbol-spacing"]).toBeGreaterThanOrEqual(300);
  });

  it("keeps lakes and bays as a single point label (琵琶湖・伊勢湾 are points in the tiles)", () => {
    expect(point.layout["symbol-placement"] ?? "point").toBe("point");
    expect(point.filter).toContainEqual(POINTS);
  });

  it("does not let the two layers both label the same feature", () => {
    expect(point.filter).not.toContainEqual(LINES);
    expect(line.filter).not.toContainEqual(POINTS);
  });

  it("writes the river name the same way as the point label (font, text, upstream min_zoom)", () => {
    expect(line.layout["text-field"]).toEqual(point.layout["text-field"]);
    expect(line.layout["text-font"]).toEqual(point.layout["text-font"]);
    expect(line.filter).toContainEqual(["<=", ["get", "min_zoom"], ["zoom"]]);
    expect(line.minzoom).toBe(point.minzoom);
  });

  it("sits right after the point label in all six styles", () => {
    for (const name of STYLES) {
      const ids = layersOf(name).map((l) => l.id);
      expect(ids.indexOf("label-waterway"), name).toBe(ids.indexOf("label-water") + 1);
      expect(layer(name, "label-waterway").layout, name).toEqual(line.layout);
      expect(layer(name, "label-waterway").filter, name).toEqual(line.filter);
    }
  });
});
