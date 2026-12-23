import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { NEAREST_EXIT, findFloorPath, floorSteps, readFloor } from "../src/floor-route.js";

/**
 * **zumen の見本 457（タイタニック号の一等の大階段とエレベーターのまわり）で答え合わせをする。**
 *
 * 1911 年の甲板図（The Shipbuilder 特別号 Plate IV）から起こした網で、B〜E 甲板を縦につなぐ。
 * 見本 456 より上下の道が長く続く（大階段で 2 甲板ぶん下りる）ので、
 * **「どこで降りるか」を手順に出せているか**もここで縛る。
 *
 * `routes` は zumen が先に選んだ道（6 本）。食い違ったら、どちらが正しいかを zumen と決める。
 */
const json = JSON.parse(readFileSync(new URL("../../../apps/demo/data/floor-457/routes.json", import.meta.url), "utf8"));
const floor = /** @type {NonNullable<ReturnType<typeof readFloor>>} */ (readFloor(json));

/** @type {{ id: string, from: string, to: string, kind: string, points: { id: string, say?: string }[] }[]} */
const answers = json.routes;

/**
 * @param {string} from
 * @param {string} to
 * @param {boolean} [stepFree]
 */
function stepsOf(from, to, stepFree = false) {
  const path = /** @type {NonNullable<ReturnType<typeof findFloorPath>>} */ (findFloorPath(floor, from, to, { stepFree }));
  return floorSteps(floor, path, { stepFree });
}

describe("zumen の見本 457 と答え合わせ", () => {
  it("網を全部読む（点 44・道 108）", () => {
    expect(floor.points).toHaveLength(44);
    expect(floor.ways).toHaveLength(108);
    expect(answers).toHaveLength(6);
  });

  for (const answer of answers) {
    it(`${answer.id}：選ぶ道と、手順の文が一致する`, () => {
      const stepFree = answer.kind === "stepfree";
      const path = findFloorPath(floor, answer.from, answer.to, { stepFree });
      expect(path?.map((point) => point.id)).toEqual(answer.points.map((point) => point.id));
      const said = answer.points.flatMap((point) => (point.say ? [point.say] : []));
      expect(floorSteps(floor, /** @type {NonNullable<typeof path>} */ (path), { stepFree }).map((step) => step.text)).toEqual(said);
    });
  }

  it("**いちばん近い出口は、大階段で Boat 甲板へ上る道**", () => {
    expect(findFloorPath(floor, "e-stbd", NEAREST_EXIT)?.at(-1)?.id).toBe("boat");
  });

  it("**階段を使わないと出口に着かない**（エレベーターは A 甲板どまり）", () => {
    expect(findFloorPath(floor, "e-stbd", NEAREST_EXIT, { stepFree: true })).toBeNull();
    expect(findFloorPath(floor, "prom-p", NEAREST_EXIT, { stepFree: true })).toBeNull();
  });

  it("**上下の手順に、降りる所を添える**（文には甲板が書いてないので、続いた上下の道の最後の点から組み立てる）", () => {
    expect(stepsOf("prom-p", "reception").map((step) => step.arrive)).toEqual(["", "大階段（D 甲板）", ""]);
    expect(stepsOf("prom-p", "reception", true).find((step) => step.text === "エレベーターに乗る")?.arrive).toBe("ELEV（D 甲板）");
    expect(stepsOf("e-stbd", "reception").find((step) => step.text === "大階段を上る")?.arrive).toBe("大階段（D 甲板）");
  });

  it("出口へ上る道では、次の手順の手前で区切り、行き先そのものは重ねて書かない", () => {
    const steps = stepsOf("e-stbd", NEAREST_EXIT);
    // 大階段を上る → 次の手順（いちばん上の段）の始まりの A 甲板まで
    expect(steps.find((step) => step.text === "大階段を上る")?.arrive).toBe("大階段（A 甲板。Plate IV の外）");
    // 最後の上下の道は、着く所が行き先そのもの。行き先は見出しに出ているので、添えない
    expect(steps.at(-1)?.arrive).toBe("");
  });
});
