/**
 * 停留所の時刻表を読む。**DOM を触らない。**
 *
 * **時刻は MMJ が持たない。**使う側が点の属性に入れて渡す（`<mmj-poi card-timetable>`）:
 *
 * ```json
 * "timetable": [
 *   { "label": "京都駅前 ゆき", "day": "平日",   "times": ["06:05", "06:20", "07:02"] },
 *   { "label": "京都駅前 ゆき", "day": "土休日", "times": "06:30, 07:30" } ]
 * ```
 *
 * **曜日の判断はしない。**祝日の表を持つと、それはデータを持つことになる。
 * どの表を「いま」とみなすかは頁が決める（既定は最初の表）。
 */
export type HourRow = {
    hour: number;
    minutes: string[];
};
export type Timetable = {
    label: string;
    day?: string;
    hours: HourRow[];
};
/**
 * 時刻表を読む。**時の行ごとに分を並べる**（停留所の掲示と同じ形）。
 *
 * @param {Record<string, unknown> | null | undefined} properties
 * @param {string | null | undefined} key 時刻表が入っている属性名
 * @returns {Timetable[]}
 */
export declare function buildTimetable(properties: Record<string, unknown> | null | undefined, key: string | null | undefined): Timetable[];
/**
 * いまから先の便。**今の分に出る便は数える**（走れば乗れる）。
 * **終バスのあとは空を返す**（翌日の始発へ回さない。曜日が変わると表が変わるため）。
 *
 * @param {Timetable} table
 * @param {{ hour: number, minute: number }} now
 * @param {number} [count]
 * @returns {{ time: string, inMinutes: number }[]}
 */
export declare function nextDepartures(table: Timetable, now: {
    hour: number;
    minute: number;
}, count?: number): {
    time: string;
    inMinutes: number;
}[];
