import { describe, expect, it } from "vitest";

import { AXE_TAGS, axeFindings, countByImpact, readAxe } from "../src/axe.js";

const violation = (id: string, impact: string, nodes = 1) => ({
  id,
  impact,
  nodes: Array.from({ length: nodes }, (_, index) => ({ target: [`#el${index}`] })),
});

describe("axe の結果を指摘にする", () => {
  it("critical と serious だけを止める指摘にする（moderate・minor は数えるだけ）", () => {
    const found = axeFindings("route.html", 390, [
      violation("color-contrast", "serious", 3),
      violation("button-name", "critical"),
      violation("region", "moderate"),
      violation("landmark-unique", "minor"),
    ]);
    expect(found.map((finding) => finding.rule)).toEqual(["axe", "axe"]);
    expect(found[0]?.detail).toContain("route.html @390");
    expect(found[0]?.detail).toContain("color-contrast");
    expect(found[0]?.detail).toContain("3 か所");
    expect(found[0]?.detail).toContain("#el0");
  });

  it("重さごとに数える", () => {
    expect(
      countByImpact([violation("a", "serious", 2), violation("b", "serious"), violation("c", "minor")]),
    ).toEqual({ critical: 0, serious: 2, moderate: 0, minor: 1 });
  });

  it("WCAG 2.2 の AA までの規則で測る", () => {
    expect(AXE_TAGS).toEqual(expect.arrayContaining(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]));
  });
});

describe("頁から返った値を読む", () => {
  it("形の合わない値は null（測れなかったことを、違反 0 件と取り違えない）", () => {
    expect(readAxe(undefined)).toBeNull();
    expect(readAxe({ violations: "x" })).toBeNull();
    expect(readAxe({ error: "axe is not defined" })).toBeNull();
  });

  it("違反の並びを読む", () => {
    expect(readAxe({ violations: [violation("a", "serious")] })).toEqual([violation("a", "serious")]);
    expect(readAxe({ violations: [] })).toEqual([]);
  });
});
