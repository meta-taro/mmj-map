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

const TIME = /^([01]?\d|2[0-3]):([0-5]\d)$/;

/**
 * @typedef {{ hour: number, minutes: string[] }} HourRow
 * @typedef {{ label: string, day?: string, hours: HourRow[] }} Timetable
 */

/** @param {unknown} value */
function text(value) {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

/**
 * 読める時刻だけを、分に直して並べる。**読めないものは捨てる**（推測で直さない）。
 * @param {unknown} raw
 * @returns {number[]}
 */
function readTimes(raw) {
  const list = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(/[,\n]/) : [];
  /** @type {number[]} */
  const out = [];
  for (const item of list) {
    const match = typeof item === "string" ? TIME.exec(item.trim()) : null;
    if (match) out.push(Number(match[1]) * 60 + Number(match[2]));
  }
  return out.toSorted((a, b) => a - b);
}

/**
 * 分の並びを、時の行ごとにまとめる。
 * @param {number[]} times
 * @returns {HourRow[]}
 */
function byHour(times) {
  /** @type {HourRow[]} */
  const hours = [];
  for (const minutes of times) {
    const hour = Math.floor(minutes / 60);
    const mm = String(minutes % 60).padStart(2, "0");
    const row = hours.at(-1);
    if (row && row.hour === hour) row.minutes.push(mm);
    else hours.push({ hour, minutes: [mm] });
  }
  return hours;
}

/**
 * 時刻表を読む。**時の行ごとに分を並べる**（停留所の掲示と同じ形）。
 *
 * @param {Record<string, unknown> | null | undefined} properties
 * @param {string | null | undefined} key 時刻表が入っている属性名
 * @returns {Timetable[]}
 */
export function buildTimetable(properties, key) {
  if (!key) return [];
  const raw = properties?.[key];
  if (!Array.isArray(raw)) return [];
  /** @type {Timetable[]} */
  const tables = [];
  for (const item of raw) {
    const label = text(item?.label);
    const times = readTimes(item?.times);
    if (!label || times.length === 0) continue;
    /** @type {Timetable} */
    const table = { label, hours: byHour(times) };
    const day = text(item?.day);
    if (day) table.day = day;
    tables.push(table);
  }
  return tables;
}

/**
 * いまから先の便。**今の分に出る便は数える**（走れば乗れる）。
 * **終バスのあとは空を返す**（翌日の始発へ回さない。曜日が変わると表が変わるため）。
 *
 * @param {Timetable} table
 * @param {{ hour: number, minute: number }} now
 * @param {number} [count]
 * @returns {{ time: string, inMinutes: number }[]}
 */
export function nextDepartures(table, now, count = 3) {
  const current = now.hour * 60 + now.minute;
  /** @type {{ time: string, inMinutes: number }[]} */
  const out = [];
  for (const row of table.hours) {
    for (const mm of row.minutes) {
      const at = row.hour * 60 + Number(mm);
      if (at < current) continue;
      out.push({ time: `${String(row.hour).padStart(2, "0")}:${mm}`, inMinutes: at - current });
      if (out.length >= count) return out;
    }
  }
  return out;
}
