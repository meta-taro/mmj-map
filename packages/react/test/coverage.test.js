// @ts-expect-error -- この包みは Node の型を入れていない（試験のためだけに依存を足さない）
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

/** 文字として読む（包みの index.js を import すると、フレームワークの読み込みまで走る） */
const read = (/** @type {string} */ path) => /** @type {string} */ readFileSync(new URL(path, import.meta.url), "utf8");

describe("包みの抜け", () => {
  it("@mmj-map/elements が登録する要素は、すべて包みに出ている", () => {
    // 0.17.0 で足した 3 つが包みに入らないまま、0.18.0 まで気づかなかった
    const defined = [...read("../../elements/src/index.js").matchAll(/define\("(mmj-[a-z-]+)"/g)].map((m) => m[1]);
    const wrapped = new Set([...read("../src/index.js").matchAll(/createComponent\("(mmj-[a-z-]+)"/g)].map((m) => m[1]));
    const typed = read("../src/index.d.ts");
    expect(defined.length).toBeGreaterThan(10);
    expect(defined.filter((tag) => !wrapped.has(tag))).toEqual([]);
    const names = defined.map((tag) => tag.replace(/(^|-)([a-z])/g, (/** @type {string} */ _, /** @type {string} */ __, /** @type {string} */ c) => c.toUpperCase()));
    expect(names.filter((name) => !typed.includes(`export declare const ${name}:`))).toEqual([]);
  });
});
