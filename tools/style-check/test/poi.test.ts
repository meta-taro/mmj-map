import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * ベース地図の目印（`label-poi`）は、**出す kind を選ぶ**方式にしてある。
 * 除外の一覧にすると、上流が kind を増やした日に自販機や横断歩道が地図に並ぶ。
 *
 * 群ごとに出しはじめる倍率を変える:
 *
 *   z13 目印（どこにいるかが分かる大物）/ z15 用がある場所 / z16 店（密度が高い）
 *
 * どの群も、上流の `min_zoom` を併せて見る（上流の判断を捨てない）。
 */
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const STYLES = ["dark", "light", "ink", "sand", "neon", "candy"].map((n) => `modern-${n}`);

type Expr = unknown[];

function poiLayer(name: string): { minzoom: number; filter: Expr } {
  const style = JSON.parse(readFileSync(resolve(repoRoot, `styles/${name}.json`), "utf8")) as {
    layers: { id: string; minzoom: number; filter: Expr }[];
  };
  const layer = style.layers.find((l) => l.id === "label-poi");
  if (!layer) throw new Error(`${name} に label-poi がありません`);
  return layer;
}

/**
 * filter の中の `["step", ["zoom"], ["in", ["get","kind"], ["literal", […]]], 15, …]` から、その倍率で出る kind を読む。
 * **段ごとに `in` を置く。**配列を段で出し分けると、件数の違う配列は MapLibre では別の型になり、
 * 地図が読み込みで落ちる（`Expected array<string, 7> but found array<string, 20>`・2026-11-30 に実物で踏んだ）。
 */
function kindsAt(filter: Expr, zoom: number): string[] {
  const step = filter.find(
    (c): c is Expr => Array.isArray(c) && c[0] === "step" && JSON.stringify(c[1]) === '["zoom"]',
  );
  if (!step) throw new Error("倍率で群を切り替える step がありません");
  const listOf = (clause: unknown): string[] => {
    const c = clause as Expr;
    if (c[0] !== "in" || JSON.stringify(c[1]) !== '["get","kind"]') throw new Error("段の中身が kind の in ではありません");
    return (c[2] as Expr)[1] as string[];
  };
  let current = listOf(step[2]);
  for (let i = 3; i < step.length; i += 2) {
    if (zoom >= (step[i] as number)) current = listOf(step[i + 1]);
  }
  return current;
}

const measured = JSON.parse(
  readFileSync(resolve(repoRoot, "tools/style-check/src/poi-kinds.json"), "utf8"),
) as { kinds: string[] };

describe("label-poi（ベース地図の目印）", () => {
  const { minzoom, filter } = poiLayer("modern-dark");

  it("starts at z13, where the landmarks start", () => {
    expect(minzoom).toBe(13);
  });

  it("shows landmarks such as the stadium from z13 (京セラドーム was missing before)", () => {
    const z13 = kindsAt(filter, 13);
    for (const kind of ["stadium", "museum", "university", "hospital", "park", "attraction", "castle"]) {
      expect(z13).toContain(kind);
    }
    expect(z13).not.toContain("post_office");
    expect(z13).not.toContain("convenience");
  });

  it("adds places people go to on purpose at z15, and shops only at z16", () => {
    expect(kindsAt(filter, 15)).toContain("post_office");
    expect(kindsAt(filter, 15)).not.toContain("convenience");
    expect(kindsAt(filter, 16)).toContain("convenience");
  });

  it("only adds kinds as you zoom in, never drops one", () => {
    for (const [from, to] of [[13, 15], [15, 16], [16, 18]] as const) {
      const later = kindsAt(filter, to);
      expect(kindsAt(filter, from).filter((k) => !later.includes(k))).toEqual([]);
    }
  });

  it("never shows kinds that double another layer or are not places (丁目・川・のりば・自販機)", () => {
    const all = kindsAt(filter, 22);
    for (const kind of ["administrative", "water", "platform", "vending_machine", "crossing", "tree", "station"]) {
      expect(all).not.toContain(kind);
    }
  });

  it("still respects the upstream min_zoom", () => {
    expect(filter).toContainEqual(["<=", ["get", "min_zoom"], ["zoom"]]);
  });

  it("lists only kinds that exist in the tiles (a typo would silently draw nothing)", () => {
    expect(kindsAt(filter, 22).filter((k) => !measured.kinds.includes(k))).toEqual([]);
  });

  it("is the same in all six styles", () => {
    for (const name of STYLES) {
      expect(poiLayer(name).filter, name).toEqual(filter);
      expect(poiLayer(name).minzoom, name).toBe(minzoom);
    }
  });
});
