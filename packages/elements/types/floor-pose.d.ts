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
/** 目から床までの高さ（m）。人が胸の前で持つ高さの目安 */
export declare const EYE_HEIGHT = 1.4;
/** 画面の縦に映る範囲（度）。携帯の主のカメラを縦に持ち、画面いっぱいに敷いたときの目安 */
export declare const VERTICAL_FOV = 70;
export type Vector = [number, number, number];
export type Matrix = [Vector, Vector, Vector];
export type OrientationLike = {
    alpha: number | null;
    beta: number | null;
    gamma: number | null;
    absolute: boolean;
    webkitCompassHeading?: number;
};
export type View = {
    width: number;
    height: number;
    top?: number;
    bottom?: number;
};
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
export declare function rotationMatrix(alpha: number, beta: number, gamma: number): Matrix;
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
export declare function blendAngle(previous: number | null, next: number | null, weight: number): number | null;
/**
 * 端末の回転と、ならしたずれ `offset` から、いま向いている実際の方角（北から右回りの度）。
 * 傾きが分からなければ null。
 *
 * @param {OrientationLike} event
 * @param {number} offset
 * @returns {number | null}
 */
export declare function poseHeading(event: OrientationLike, offset: number): number | null;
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
export declare function yawOffset(event: OrientationLike, matrix: Matrix): number | null;
/**
 * 地面の座標の点（目の位置を原点・m）を、背面のカメラの映像の上の位置へ映す。
 * カメラの前に無い点は null。画面の外の点も位置を返す（はみ出しは描く側で切る）。
 *
 * @param {Matrix} matrix
 * @param {Vector} point
 * @param {View} view
 * @returns {{ x: number, y: number } | null}
 */
export declare function projectPoint(matrix: Matrix, point: Vector, view: View): {
    x: number;
    y: number;
} | null;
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
export declare function floorArrows(event: OrientationLike, target: number, view: View, options?: {
    offset?: number | null;
}): {
    distance: number;
    points: [number, number][];
}[];
