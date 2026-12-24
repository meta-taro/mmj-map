import { describe, expect, it } from "vitest";
import { compassHeading } from "../src/floor-heading.js";
import {
  EYE_HEIGHT,
  blendAngle,
  floorArrows,
  poseHeading,
  projectPoint,
  rotationMatrix,
  yawOffset,
} from "../src/floor-pose.js";

/** @typedef {{ alpha: number | null, beta: number | null, gamma: number | null, absolute: boolean, webkitCompassHeading?: number }} OrientationLike */
/** @typedef {{ distance: number, points: [number, number][] }} Arrow */

// 縦長の携帯の画面（390×844）
const view = { width: 390, height: 844 };

/**
 * 縦に立てて持つ（背面が水平）。absolute の alpha=0 で北、270 で東を向く
 *
 * @param {number} alpha
 * @param {Partial<OrientationLike>} [extra]
 * @returns {OrientationLike}
 */
const upright = (alpha, extra = {}) => ({ alpha, beta: 90, gamma: 0, absolute: true, ...extra });

/** @param {number} value @param {number} expected @param {number} [digits] */
const close = (value, expected, digits = 1) => expect(value).toBeCloseTo(expected, digits);

/**
 * 映した点。カメラの前に無ければ試験を落とす
 *
 * @param {{ x: number, y: number } | null} point
 */
const seen = (point) => {
  if (point === null) throw new Error("カメラの前に無い点でした");
  return point;
};

/** @param {Arrow} arrow */
const xsOf = (arrow) => arrow.points.map(([x]) => x);
/** @param {Arrow} arrow */
const width = (arrow) => Math.max(...xsOf(arrow)) - Math.min(...xsOf(arrow));
/** @param {Arrow} arrow */
const top = (arrow) => Math.min(...arrow.points.map(([, y]) => y));

describe("端末の傾きから、床の上の点を画面へ映す", () => {
  it("背面が向く方角は、向きの計算（compassHeading）と同じになる", () => {
    /** @type {[number, number, number][]} */
    const poses = [[0, 90, 0], [270, 90, 0], [30, 60, 10], [200, 75, -20], [123, 45, 5]];
    for (const [alpha, beta, gamma] of poses) {
      const [[, , eastOfScreen], [, , northOfScreen]] = rotationMatrix(alpha, beta, gamma);
      const fromMatrix = ((Math.atan2(-eastOfScreen, -northOfScreen) * 180) / Math.PI + 360) % 360;
      close(fromMatrix, compassHeading({ alpha, beta, gamma, absolute: true }) ?? Number.NaN, 6);
    }
  });

  it("北を向いて立てて持つと、北の目の高さの点は画面の真ん中に出る", () => {
    const point = seen(projectPoint(rotationMatrix(0, 90, 0), [0, 5, 0], view));
    close(point.x, 195);
    close(point.y, 422);
  });

  it("目の高さより下（床）の点は、真ん中より下に出る", () => {
    const point = seen(projectPoint(rotationMatrix(0, 90, 0), [0, 5, -EYE_HEIGHT], view));
    close(point.x, 195);
    expect(point.y).toBeGreaterThan(422);
  });

  it("45° 下へ傾けると、前へ目の高さぶん離れた床の点が真ん中に来る", () => {
    const point = seen(projectPoint(rotationMatrix(0, 45, 0), [0, EYE_HEIGHT, -EYE_HEIGHT], view));
    close(point.x, 195);
    close(point.y, 422);
  });

  it("右（東）の点は右に、背中の側の点は出さない（null）", () => {
    const matrix = rotationMatrix(0, 90, 0);
    expect(seen(projectPoint(matrix, [1, 5, 0], view)).x).toBeGreaterThan(195);
    expect(projectPoint(matrix, [0, -5, 0], view)).toBeNull();
    expect(projectPoint(matrix, [5, 0, 0], view)).toBeNull();
  });

  it("東を向くと（alpha=270）、東の点が真ん中に来る", () => {
    const point = seen(projectPoint(rotationMatrix(270, 90, 0), [5, 0, 0], view));
    close(point.x, 195);
    close(point.y, 422);
  });
});

describe("iPhone のように alpha が北を指さないときの、ずれの直し", () => {
  it("absolute の端末はずれが 0", () => {
    expect(yawOffset(upright(40), rotationMatrix(40, 90, 0))).toBe(0);
  });

  it("webkitCompassHeading が 90 で、alpha からの向きが 0 なら、ずれは 90", () => {
    const event = upright(0, { absolute: false, webkitCompassHeading: 90 });
    close(yawOffset(event, rotationMatrix(0, 90, 0)) ?? Number.NaN, 90, 6);
  });

  it("方角の分からない端末は null", () => {
    expect(yawOffset(upright(0, { absolute: false }), rotationMatrix(0, 90, 0))).toBeNull();
  });
});

describe("床に置く矢印（進む向きに並ぶ山形）", () => {
  /**
   * 少し下へ向けて持つ（背面が水平から 20° 下）
   *
   * @param {number} alpha
   * @param {Partial<OrientationLike>} [extra]
   */
  const held = (alpha, extra = {}) => upright(alpha, { beta: 70, ...extra });

  it("進む向きを向いていると、山形が画面の真ん中の縦の線に並び、奥ほど上で小さい", () => {
    const arrows = floorArrows(held(0), 0, view);
    expect(arrows.length).toBeGreaterThanOrEqual(3);
    for (const arrow of arrows) close((Math.min(...xsOf(arrow)) + Math.max(...xsOf(arrow))) / 2, 195, 0);
    arrows.slice(1).forEach((farther, index) => {
      const nearer = /** @type {Arrow} */ (arrows[index]);
      expect(top(farther)).toBeLessThan(top(nearer));
      expect(width(farther)).toBeLessThan(width(nearer));
    });
  });

  it("山形の先は奥（画面の上）を指す。空ではなく床の上を前へ", () => {
    const [nearest] = floorArrows(held(0), 0, view);
    if (!nearest) throw new Error("山形が出ませんでした");
    const [leftWing, tip, rightWing] = nearest.points;
    if (!leftWing || !tip || !rightWing) throw new Error("山形の角が足りません");
    expect(tip[1]).toBeLessThan(leftWing[1]);
    expect(tip[1]).toBeLessThan(rightWing[1]);
    // 山形は真ん中の高さより下（床）にある
    for (const [, y] of nearest.points) expect(y).toBeGreaterThan(422);
  });

  it("少し右へ進む向きなら、山形は右に寄る", () => {
    const arrows = floorArrows(held(0), 12, view);
    expect(arrows.length).toBeGreaterThan(0);
    for (const arrow of arrows) expect(Math.min(...xsOf(arrow))).toBeGreaterThan(195);
  });

  it("うしろへ進む向きなら、画面に山形は出ない", () => {
    expect(floorArrows(held(0), 180, view)).toEqual([]);
  });

  it("iPhone（webkitCompassHeading）でも、実際の方角に置く", () => {
    // alpha は北と無関係に 0。実際は東を向いている
    const event = held(0, { absolute: false, webkitCompassHeading: 90 });
    expect(floorArrows(event, 90, view).length).toBeGreaterThanOrEqual(3);
    expect(floorArrows(event, 0, view)).toEqual([]);
  });

  it("床と平行に持つと（カメラが真下）、足もとの床に山形を置き、先は画面の上（端末の上の辺の向き）を指す", () => {
    const arrows = floorArrows(upright(0, { beta: 8 }), 0, view);
    expect(arrows.length).toBeGreaterThanOrEqual(2);
    for (const arrow of arrows) {
      const [leftWing, tip, rightWing] = arrow.points;
      if (!leftWing || !tip || !rightWing) throw new Error("山形の角が足りません");
      expect(tip[1]).toBeLessThan(Math.min(leftWing[1], rightWing[1]));
      close((Math.min(...xsOf(arrow)) + Math.max(...xsOf(arrow))) / 2, 195, 0);
    }
  });

  it("iPhone を床と平行に持っても、実際の方角に置く", () => {
    // 上の辺を少し下げて持つ（beta が負）。背面の向きで決めると 180° 逆になる
    const event = upright(0, { beta: -4, absolute: false, webkitCompassHeading: 90 });
    close(yawOffset(event, rotationMatrix(0, -4, 0)) ?? Number.NaN, 90, 6);
    expect(floorArrows(event, 90, view).length).toBeGreaterThanOrEqual(2);
    // 真下を見ていると足もとはうしろも映る。うしろへ進むなら、山形の先は画面の下を指す
    const [behind] = floorArrows(event, 270, view);
    if (!behind) throw new Error("足もとに山形が出ませんでした");
    const [leftWing, tip, rightWing] = behind.points;
    if (!leftWing || !tip || !rightWing) throw new Error("山形の角が足りません");
    expect(tip[1]).toBeGreaterThan(Math.max(leftWing[1], rightWing[1]));
  });

  it("方角が分からなければ出さない", () => {
    expect(floorArrows(held(0, { absolute: false }), 0, view)).toEqual([]);
  });
});

describe("方角のぶれを抑える（iPhone の方位は 1 回ごとに数度ゆれる）", () => {
  it("前の値へ、新しい値を少しずつ寄せる", () => {
    close(blendAngle(10, 20, 0.25) ?? Number.NaN, 12.5, 6);
  });

  it("北をまたいでも、近いほうへ寄せる（350° と 10° の間は 0°）", () => {
    close(blendAngle(350, 10, 0.5) ?? Number.NaN, 0, 6);
    close(blendAngle(10, 350, 0.5) ?? Number.NaN, 0, 6);
  });

  it("前の値が無ければ新しい値、新しい値が無ければ前の値", () => {
    expect(blendAngle(null, 40, 0.1)).toBe(40);
    expect(blendAngle(40, null, 0.1)).toBe(40);
    expect(blendAngle(null, null, 0.1)).toBeNull();
  });

  it("渡したずれで山形を置く（事象ごとのずれを使わない）", () => {
    // 方位は 90（東）と出ているが、ならしたずれは 0。ならしたほうを信じる
    const event = upright(0, { beta: 70, absolute: false, webkitCompassHeading: 90 });
    expect(floorArrows(event, 0, view, { offset: 0 }).length).toBeGreaterThanOrEqual(3);
    expect(floorArrows(event, 90, view, { offset: 0 })).toEqual([]);
  });

  it("ならしたずれから、いま向いている方角を出す", () => {
    const event = upright(0, { absolute: false, webkitCompassHeading: 90 });
    close(poseHeading(event, 90) ?? Number.NaN, 90, 6);
    close(poseHeading(event, -30) ?? Number.NaN, 330, 6);
    expect(poseHeading({ ...event, alpha: null }, 90)).toBeNull();
  });
});

describe("上と下の帯に隠れる山形は出さない", () => {
  it("上の帯の下にしか無い山形は返さず、返すものは帯の外に見える所がある", () => {
    const flat = upright(0, { beta: 8 });
    const all = floorArrows(flat, 0, view);
    const banded = floorArrows(flat, 0, { ...view, top: 300, bottom: 200 });
    expect(banded.length).toBeLessThan(all.length);
    expect(banded.length).toBeGreaterThanOrEqual(1);
    for (const arrow of banded) {
      expect(arrow.points.some(([, y]) => y >= 300 && y <= 844 - 200)).toBe(true);
    }
  });
});
