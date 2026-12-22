import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { findFloorPath, floorSteps, readFloor } from "../src/floor-route.js";

/**
 * **zumen の見本 456（架空の複合施設）で答え合わせをする。**
 *
 * 網の `routes` は、図を描いた zumen が先に選んだ道（主な道と段差なしの道を 2 つの入口から・計 4 本）。
 * MMJ が網から選ぶ道が、これと 1 本でも食い違えば落ちる。
 * 食い違ったら、どちらの選び方が正しいかを zumen と決める（黙って片方に合わせない）。
 */
const json = JSON.parse(readFileSync(new URL("../../../apps/demo/data/floor-456/routes.json", import.meta.url), "utf8"));
const floor = /** @type {NonNullable<ReturnType<typeof readFloor>>} */ (readFloor(json));

/** @type {{ id: string, from: string, to: string, kind: string, points: { id: string, say?: string }[] }[]} */
const answers = json.routes;

describe("zumen の見本 456 と答え合わせ", () => {
  it("網を全部読む（点 38・道 84）", () => {
    expect(floor.points).toHaveLength(38);
    expect(floor.ways).toHaveLength(84);
    expect(answers).toHaveLength(4);
  });

  for (const answer of answers) {
    it(`${answer.id}：選ぶ道と、手順の文が一致する`, () => {
      const path = findFloorPath(floor, answer.from, answer.to, { stepFree: answer.kind === "stepfree" });
      expect(path?.map((point) => point.id)).toEqual(answer.points.map((point) => point.id));
      const said = answer.points.flatMap((point) => (point.say ? [point.say] : []));
      expect(floorSteps(floor, /** @type {NonNullable<typeof path>} */ (path)).map((step) => step.text)).toEqual(said);
    });
  }
});
