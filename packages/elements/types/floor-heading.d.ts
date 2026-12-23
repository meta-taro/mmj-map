/**
 * 施設の中の道順を、カメラの映像の上に向きで出すための決めごと（試し）。DOM を触らない。
 *
 * **向きは図からは取らない。**施設の案内図は立体（斜めから見た図）で描かれることが多く、
 * 図の上の角度は実際の方角と食い違う。そこで、施設が道ごとに実際の向き（北から右回りの度）を
 * 測って渡す（MMJ は向きを持たない）。向きの無い道（エレベーターなど）には矢印を出さない。
 */
/** この角度までは「まっすぐ前」と言う */
export declare const STRAIGHT_DEG = 20;
/** この角度を超えたら「うしろへ」と言う */
export declare const BEHIND_DEG = 150;
/**
 * 背面の向きを地面へ映した長さがこれより短いと、端末を寝かせているとみなし、上の辺の向きを使う。
 * 寝かせて持つと背面はほぼ真下で、上の辺を少し上げ下げするだけで背面の向きが 180° 入れ替わるため
 */
export declare const FLAT_HOLD = 0.35;
/** @param {{ from: string, to: string }} way */
export declare const wayKey: (way: {
    from: string;
    to: string;
}) => string;
/**
 * 施設が渡す道ごとの向き `{ version: 1, ways: { "点>点": 度 } }` を読む。**読めないものは null。**
 * 数でない値の道は捨てる（その道には矢印を出さない）。
 *
 * @param {unknown} json
 * @returns {Map<string, number> | null}
 */
export declare function readHeadings(json: unknown): Map<string, number> | null;
/**
 * 手順が始まる道の向き。無ければ null。
 *
 * @param {{ way: { from: string, to: string } }} step
 * @param {Map<string, number>} headings
 */
export declare function headingOfStep(step: {
    way: {
        from: string;
        to: string;
    };
}, headings: Map<string, number>): number | null;
/**
 * 端末の背面（カメラ）が向いている方角。北から右回りの度。**取れなければ null。**
 *
 * iPhone の Safari は `webkitCompassHeading` に方角をくれる。ほかは北を基準にした
 * `alpha`・`beta`・`gamma`（`absolute` が true のもの）から、背面の向きを地面へ映して求める
 * （W3C の DeviceOrientation の仕様の例と同じ計算）。寝かせて持つと背面は床を向くので、
 * そのときは端末の上の辺の向きを使う（{@link FLAT_HOLD}）。
 *
 * @param {{ alpha: number | null, beta: number | null, gamma: number | null, absolute: boolean, webkitCompassHeading?: number }} event
 * @returns {number | null}
 */
export declare function compassHeading(event: {
    alpha: number | null;
    beta: number | null;
    gamma: number | null;
    absolute: boolean;
    webkitCompassHeading?: number;
}): number | null;
/**
 * 進む向き `target` を、いま向いている向き `heading` から見た角度。右がプラスで、-180 より大きく 180 以下。
 *
 * @param {number} target
 * @param {number} heading
 */
export declare function turnBetween(target: number, heading: number): number;
/**
 * 角度をことばにする。画面を読み上げる人と、方角が取れない端末のために、矢印と並べて出す。
 *
 * @param {number} turn turnBetween の値
 */
export declare function turnWord(turn: number): "うしろへ" | "まっすぐ前" | "右へ" | "左へ";
