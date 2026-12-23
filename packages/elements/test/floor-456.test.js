import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { headingOfStep, readHeadings, turnBetween, turnWord } from "../src/floor-heading.js";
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

/**
 * **デモの架空の向き（headings.json）が、手順の文と食い違わないこと。**
 * 文に「左奥へ」とあるのに矢印が右を指すと、カメラに重ねた案内が嘘になる。
 * 上下の道には向きが無いので、その前の歩く道の向きから曲がる向きを見る。
 */
describe("見本 456 の架空の向きと、手順の文", () => {
  const headings = /** @type {Map<string, number>} */ (
    readHeadings(JSON.parse(readFileSync(new URL("../../../apps/demo/data/floor-456/headings.json", import.meta.url), "utf8")))
  );

  /** @param {string} from @param {string} to @param {boolean} stepFree */
  function turnsOf(from, to, stepFree) {
    const path = /** @type {NonNullable<ReturnType<typeof findFloorPath>>} */ (findFloorPath(floor, from, to, { stepFree }));
    const walked = floorSteps(floor, path, { stepFree }).flatMap((step) => {
      const heading = headingOfStep(step, headings);
      return heading === null ? [] : [{ text: step.text, heading }];
    });
    return walked.slice(1).map((step, at) => ({ text: step.text, word: turnWord(turnBetween(step.heading, walked[at]?.heading ?? 0)) }));
  }

  it("歩く道には全部向きがある（駅前デッキ口からカフェ）", () => {
    const path = /** @type {NonNullable<ReturnType<typeof findFloorPath>>} */ (findFloorPath(floor, "station", "cafe"));
    const steps = floorSteps(floor, path);
    expect(steps.map((step) => headingOfStep(step, headings) !== null)).toEqual([true, false, true]);
  });

  it("ES1 を降りて「左奥へ」は左、屋外の階段を上って「右奥へ」は右", () => {
    expect(turnsOf("station", "cafe", false)).toEqual([{ text: "降りたら 2 階に入り、左奥へ進むとカフェ", word: "左へ" }]);
    expect(turnsOf("parking", "cafe", false)).toEqual([{ text: "上りきったら 2 階に入り、右奥へ進むとカフェ", word: "右へ" }]);
  });
});
