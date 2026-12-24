/**
 * 施設の中の道順の矢印を、カメラの映像の上で**床に置いたように**見せるための決めごと（試し）。DOM を触らない。
 *
 * 画面に平らに描いた矢印は、前へ進むとき上（空）を指してしまう。そこで端末の傾き
 * （DeviceOrientation の alpha・beta・gamma）からカメラの向きを求め、目の高さから
 * {@link EYE_HEIGHT} m 下の床に、進む向きへ山形を並べて、画面へ映す。
 *
 * **分かるのは向きだけで、位置は分からない。**山形は歩いても同じ距離の先に見える
 * （床に貼り付いて近づいてくるものではない）。体を回す・端末を傾けると、床の上の同じ方角に残る。
 *
 * 座標は地面に固定した右手系で、x が東・y が北・z が上（W3C の DeviceOrientation と同じ）。
 */

import { FLAT_HOLD, compassHeading } from "./floor-heading.js";

const HALF_TURN = 180;
const FULL_TURN = 360;
const toRad = Math.PI / HALF_TURN;
/** 目から床までの高さ（m）。人が胸の前で持つ高さの目安 */
export const EYE_HEIGHT = 1.4;
/** 画面の縦に映る範囲（度）。携帯の主のカメラを縦に持ち、画面いっぱいに敷いたときの目安 */
export const VERTICAL_FOV = 70;
/** 並べる山形の数 */
const ARROW_COUNT = 4;
/** カメラが地平より上を向いているときに、見ているとみなす床の距離（m） */
const FAR_GROUND = 6;
/** 山形の半分の幅・奥行き・太さ（m）。間が 1m のときの大きさで、間に合わせて縮める */
const HALF_WIDTH = 0.35;
const DEPTH = 0.4;
const THICKNESS = 0.18;
/** これより近い（カメラの前に無い）点は映さない（m） */
const NEAR = 0.1;
/** 背面が真下・真上を向いていて、向きが決まらないとみなす長さ */
const FLAT = 1e-6;

/** @typedef {[number, number, number]} Vector */
/** @typedef {[Vector, Vector, Vector]} Matrix */
/** @typedef {{ alpha: number | null, beta: number | null, gamma: number | null, absolute: boolean, webkitCompassHeading?: number }} OrientationLike */
/**
 * 画面の大きさ（px）。`top`・`bottom` は、上と下の帯が覆う高さ（その下にしか無い山形は返さない）
 *
 * @typedef {{ width: number, height: number, top?: number, bottom?: number }} View
 */

/**
 * 端末の座標（x が画面の右・y が画面の上・z が画面から手前）を、地面の座標へ移す回転。
 * 列が端末の 3 つの軸を地面の座標で表したもの（W3C の仕様の R = Rz(alpha)·Rx(beta)·Ry(gamma)）。
 *
 * @param {number} alpha
 * @param {number} beta
 * @param {number} gamma
 * @returns {Matrix}
 */
export function rotationMatrix(alpha, beta, gamma) {
  const [cx, sx] = [Math.cos(beta * toRad), Math.sin(beta * toRad)];
  const [cy, sy] = [Math.cos(gamma * toRad), Math.sin(gamma * toRad)];
  const [cz, sz] = [Math.cos(alpha * toRad), Math.sin(alpha * toRad)];
  return [
    [cz * cy - sz * sx * sy, -cx * sz, cy * sz * sx + cz * sy],
    [cy * sz + cz * sx * sy, cz * cx, sz * sy - cz * cy * sx],
    [-cx * sy, sx, cx * cy],
  ];
}

/**
 * 回転から求めた、端末が向いている方角（北から右回りの度）。
 * 立てて持つなら背面の向き、床と平行に近いなら上の辺の向き（compassHeading と同じ決め方・{@link FLAT_HOLD}）。
 *
 * @param {Matrix} matrix
 */
function facingOfMatrix(matrix) {
  const [[, topEast, backEast], [, topNorth, backNorth]] = matrix;
  const steep = Math.hypot(backEast, backNorth) < FLAT_HOLD;
  const [east, north] = steep ? [topEast, topNorth] : [-backEast, -backNorth];
  if (Math.hypot(east, north) < FLAT) return null;
  return (((Math.atan2(east, north) / toRad) % FULL_TURN) + FULL_TURN) % FULL_TURN;
}

/**
 * カメラの真ん中が見ている床までの、水平の距離（m）。地平より上を向いていれば {@link FAR_GROUND}。
 *
 * @param {Matrix} matrix
 */
function groundDistance(matrix) {
  const [[, , backEast], [, , backNorth], [, , backUp]] = matrix;
  const down = backUp; // 背面（-z）の上向きの成分は -backUp。正なら床を見ている
  if (down <= FLAT) return FAR_GROUND;
  return Math.min(FAR_GROUND, (EYE_HEIGHT * Math.hypot(backEast, backNorth)) / down);
}

/**
 * 山形を置く距離（m）。カメラが見ている床に合わせる。前を見ていれば 2〜5m 先、
 * 真下を見ていれば足もとから細かく並べる（どちらでも画面の中に入るように）。
 *
 * @param {Matrix} matrix
 */
function arrowDistances(matrix) {
  const ground = groundDistance(matrix);
  const start = Math.min(2, Math.max(0.3, ground * 0.5));
  const step = Math.min(1, Math.max(0.35, ground * 0.26));
  return { step, distances: Array.from({ length: ARROW_COUNT }, (_, index) => start + step * index) };
}

/**
 * 角度 `previous` を `next` へ `weight`（0〜1）だけ寄せる。北をまたぐときは近いほうを回る。
 * **iPhone の方位（webkitCompassHeading）は 1 回ごとに数度ゆれる**ので、ずれを毎回ならして使う。
 * 端末の回転（ジャイロ）は滑らかなので、速い動きはそちらが受け持ち、方位はゆっくり効く。
 *
 * @param {number | null} previous
 * @param {number | null} next
 * @param {number} weight
 * @returns {number | null}
 */
export function blendAngle(previous, next, weight) {
  if (previous === null) return next;
  if (next === null) return previous;
  const gap = ((((next - previous) % FULL_TURN) + FULL_TURN + HALF_TURN) % FULL_TURN) - HALF_TURN;
  return (((previous + gap * weight) % FULL_TURN) + FULL_TURN) % FULL_TURN;
}

/**
 * 端末の回転と、ならしたずれ `offset` から、いま向いている実際の方角（北から右回りの度）。
 * 傾きが分からなければ null。
 *
 * @param {OrientationLike} event
 * @param {number} offset
 * @returns {number | null}
 */
export function poseHeading(event, offset) {
  const { alpha, beta, gamma } = event;
  if (alpha === null || beta === null || gamma === null) return null;
  const fromMatrix = facingOfMatrix(rotationMatrix(alpha, beta, gamma));
  if (fromMatrix === null) return null;
  return ((((fromMatrix + offset) % FULL_TURN) + FULL_TURN) % FULL_TURN);
}

/**
 * 回転の北と、実際の北とのずれ（度）。実際の方角の点を、回転の座標へ移すときに引く。
 *
 * Android の `absolute` の事象は alpha が北を基準にしているので 0。iPhone の Safari は
 * alpha の基準が北と無関係で、方角は `webkitCompassHeading` にだけ入るので、その差をとる。
 * **方角が分からない端末は null。**
 *
 * @param {OrientationLike} event
 * @param {Matrix} matrix
 * @returns {number | null}
 */
export function yawOffset(event, matrix) {
  if (typeof event.webkitCompassHeading !== "number") return event.absolute ? 0 : null;
  const actual = compassHeading(event);
  const fromMatrix = facingOfMatrix(matrix);
  if (actual === null || fromMatrix === null) return null;
  return actual - fromMatrix;
}

/**
 * 地面の座標の点（目の位置を原点・m）を、背面のカメラの映像の上の位置へ映す。
 * カメラの前に無い点は null。画面の外の点も位置を返す（はみ出しは描く側で切る）。
 *
 * @param {Matrix} matrix
 * @param {Vector} point
 * @param {View} view
 * @returns {{ x: number, y: number } | null}
 */
export function projectPoint(matrix, point, view) {
  // 地面 → 端末は、回転の転置
  const [[a, b, c], [d, e, f], [g, h, i]] = matrix;
  const [east, north, up] = point;
  const right = a * east + d * north + g * up;
  const top = b * east + e * north + h * up;
  const ahead = -(c * east + f * north + i * up);
  if (ahead < NEAR) return null;
  const focal = view.height / 2 / Math.tan((VERTICAL_FOV / 2) * toRad);
  return { x: view.width / 2 + (focal * right) / ahead, y: view.height / 2 - (focal * top) / ahead };
}

/**
 * 床の上の、進む向き `bearing`（回転の座標での度）に、`distance` m 先に置いた山形の 6 つの角。
 * 順は 左の翼・先・右の翼・右の内・先の内・左の内。
 *
 * @param {number} bearing
 * @param {number} distance
 * @param {number} scale 大きさ（間が 1m のとき 1）
 * @returns {Vector[]}
 */
function chevron(bearing, distance, scale) {
  // 前へ (east, north) = (sin, cos)。右へは (cos, -sin)
  const [sin, cos] = [Math.sin(bearing * toRad), Math.cos(bearing * toRad)];
  /** @param {number} ahead @param {number} across @returns {Vector} */
  const at = (ahead, across) => [sin * ahead + cos * across, cos * ahead - sin * across, -EYE_HEIGHT];
  const [half, depth] = [HALF_WIDTH * scale, DEPTH * scale];
  const back = distance - THICKNESS * scale;
  return [
    at(distance, -half),
    at(distance + depth, 0),
    at(distance, half),
    at(back, half),
    at(back + depth, 0),
    at(back, -half),
  ];
}

/**
 * @param {{ x: number, y: number }} point
 * @param {View} view
 */
const onScreen = (point, view) =>
  point.x >= 0 &&
  point.x <= view.width &&
  point.y >= (view.top ?? 0) &&
  point.y <= view.height - (view.bottom ?? 0);

/**
 * 進む向き `target`（実際の方角・北から右回りの度）へ床に並べた山形を、画面の上の多角形で返す。
 * 近いものから順。**カメラの前に無い山形と、帯の外の画面に 1 点も入らない山形は返さない。**
 * 方角が分からなければ空。`options.offset` を渡せば、事象ごとのずれの代わりにそれを使う（{@link blendAngle} でならしたもの）。
 *
 * @param {OrientationLike} event
 * @param {number} target
 * @param {View} view
 * @param {{ offset?: number | null }} [options]
 * @returns {{ distance: number, points: [number, number][] }[]}
 */
export function floorArrows(event, target, view, options = {}) {
  const { alpha, beta, gamma } = event;
  if (alpha === null || beta === null || gamma === null) return [];
  const matrix = rotationMatrix(alpha, beta, gamma);
  const offset = options.offset ?? yawOffset(event, matrix);
  if (offset === null) return [];
  const bearing = target - offset;
  /** @type {{ distance: number, points: [number, number][] }[]} */
  const arrows = [];
  const { step, distances } = arrowDistances(matrix);
  for (const distance of distances) {
    const projected = chevron(bearing, distance, step).map((corner) => projectPoint(matrix, corner, view));
    const points = projected.filter((point) => point !== null);
    if (points.length < projected.length || !points.some((point) => onScreen(point, view))) continue;
    arrows.push({ distance, points: points.map(({ x, y }) => /** @type {[number, number]} */ ([x, y])) });
  }
  return arrows;
}
