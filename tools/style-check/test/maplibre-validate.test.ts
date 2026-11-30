import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import { describe, expect, it } from "vitest";

/**
 * MapLibre 自身の検査を、6 枚のスタイルに通す。
 *
 * 自前の検査は「参照先があるか」「6 枚の構造が同じか」を見るが、**式の型までは見ない**。
 * 2026-11-30 に、目印の filter で段ごとに件数の違う配列を出し分け、
 * 試験は全部通ったのに、地図は読み込みで `Expected array<string, 7> but found array<string, 20>` を出した。
 * 読み込む側と同じ検査をここで通す。
 */
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const STYLES = ["dark", "light", "ink", "sand", "neon", "candy"].map((n) => `modern-${n}`);

describe("MapLibre style-spec", () => {
  for (const name of STYLES) {
    it(`${name} passes MapLibre's own validation`, () => {
      const style = JSON.parse(readFileSync(resolve(repoRoot, `styles/${name}.json`), "utf8"));
      // 配信先は読み込む側が差し替える（__TILES_URL__）。検査には形だけ通る URL を入れる
      style.sources.basemap.url = "pmtiles://https://example.com/tiles.pmtiles";
      expect(validateStyleMin(style).map((e: { message: string }) => e.message)).toEqual([]);
    });
  }
});
