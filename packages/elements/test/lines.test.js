import { describe, expect, it } from "vitest";

import { buildLinesLayers, isCoveredByOther } from "../src/lines.js";

describe("buildLinesLayers", () => {
  const [casing, line, focus] = buildLinesLayers({ id: "bus", colorKey: "color", fallback: "#8fa9b8", width: 4 });

  it("draws each line in the colour it carries, and falls back when the colour cannot be read", () => {
    // to-color は読めた最初の値を使う。**読めない色（"red; x"）でも層が落ちない**
    expect(line?.paint["line-color"]).toEqual(["to-color", ["get", "color"], "#8fa9b8"]);
    expect(line?.paint["line-width"]).toBe(4);
    expect(line).toMatchObject({ id: "bus", type: "line", source: "bus" });
  });

  it("puts a dark edge under the line so it reads on any map", () => {
    expect(casing).toMatchObject({ id: "bus-casing", type: "line", source: "bus" });
    expect(casing?.paint["line-width"]).toBeGreaterThan(4);
  });

  it("keeps a thick band for the chosen line, showing nothing until one is chosen", () => {
    expect(focus).toMatchObject({ id: "bus-focus", type: "line", source: "bus" });
    expect(focus?.filter).toEqual(["==", ["id"], -1]);
    expect(focus?.paint["line-width"]).toBeGreaterThan(4);
  });

  it("draws only lines (a point or an area in the file is not drawn as a line)", () => {
    expect(JSON.stringify(line?.filter)).toContain("LineString");
  });
});

describe("isCoveredByOther", () => {
  it("leaves the tap to a stop or pin drawn on top of the line (one popup, not two)", () => {
    expect(isCoveredByOther(["mmj-poi-1-hit", "bus"], "bus")).toBe(true);
  });

  it("takes the tap when the line itself is on top", () => {
    expect(isCoveredByOther(["bus-focus", "bus", "bus-casing"], "bus")).toBe(false);
    expect(isCoveredByOther(["bus"], "bus")).toBe(false);
  });

  it("ignores the base map under the line (only other MMJ parts can take the tap)", () => {
    expect(isCoveredByOther(["label-poi", "bus"], "bus")).toBe(false);
    expect(isCoveredByOther([], "bus")).toBe(false);
  });
});
