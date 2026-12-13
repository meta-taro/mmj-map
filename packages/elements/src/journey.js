/**
 * 行程（どこからどこへ、何に乗って、何時に）を読む。**DOM を触らない。**
 *
 * **中身は MMJ が持たない。**時刻・番線・号車・運賃は、使う側が用意して渡す。
 * MMJ は「渡された行程をどう見せるか」だけを持つ（`mmj-journey.js` が描く）。
 *
 * ```json
 * { "title": "大阪から京都へ",
 *   "legs": [
 *     { "mode": "train", "line": "JR 京都線 新快速", "color": "#0072BC",
 *       "from": { "name": "大阪", "lngLat": [135.4959, 34.7025], "time": "09:00", "platform": "9 番線" },
 *       "to":   { "name": "京都", "lngLat": [135.7588, 34.9858], "time": "09:29" },
 *       "board": "前から 4 両目", "note": "…", "path": [[…], […]] } ] }
 * ```
 */

/** 描き分ける乗り物。**知らない値は `other`**（断らない。線は描く） */
export const JOURNEY_MODES = Object.freeze(["walk", "train", "subway", "bus", "ropeway", "ferry", "car", "taxi", "plane", "other"]);

/** 乗り換えに数えない（自分の足で動く区間） */
const ON_FOOT = new Set(["walk"]);

/** 飛行機の弧の膨らみ（区間の長さに対する割合）。**見た目の弧**で、実際の航路ではない */
const ARC_BOW = 0.18;
/** 弧を何本の線分で描くか */
const ARC_STEPS = 48;

const COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const TIME = /^([01]?\d|2[0-3]):([0-5]\d)$/;

/**
 * @typedef {{ name: string, lngLat: [number, number], time?: string, platform?: string }} Stop
 * @typedef {{ mode: string, from: Stop, to: Stop, line?: string, color?: string, operator?: string,
 *             board?: string, note?: string, minutes?: number, path?: [number, number][] }} Leg
 * @typedef {{ title: string, legs: Leg[] }} Journey
 */

/** @param {unknown} value */
function text(value) {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

/** @param {unknown} value @returns {[number, number] | null} */
function lngLat(value) {
  if (!Array.isArray(value) || value.length < 2) return null;
  const lng = Number(value[0]);
  const lat = Number(value[1]);
  if (!Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return [lng, lat];
}

/** @param {any} value @returns {Stop | null} */
function stop(value) {
  const at = lngLat(value?.lngLat);
  const name = text(value?.name);
  if (!at || !name) return null;
  /** @type {Stop} */
  const out = { name, lngLat: at };
  const time = text(value.time);
  if (time && TIME.test(time)) out.time = time;
  const platform = text(value.platform);
  if (platform) out.platform = platform;
  return out;
}

/**
 * 1 区間を読む。置けない区間は `null`（**投げない**。ほかの区間は描く）。
 * @param {any} raw
 * @returns {Leg | null}
 */
function leg(raw) {
  const from = stop(raw?.from);
  const to = stop(raw?.to);
  if (!from || !to) return null;
  const mode = JOURNEY_MODES.includes(raw.mode) ? raw.mode : "other";
  /** @type {Leg} */
  const out = { mode, from, to };
  for (const key of /** @type {const} */ (["line", "operator", "board", "note"])) {
    const value = text(raw[key]);
    if (value) out[key] = value;
  }
  // **色は書かれた形のときだけ通す。**路線色は事業者が決めるもので、ここで作らない
  if (typeof raw.color === "string" && COLOR.test(raw.color)) out.color = raw.color;
  const minutes = Number(raw.minutes);
  if (raw.minutes !== undefined && Number.isFinite(minutes) && minutes >= 0) out.minutes = minutes;
  if (Array.isArray(raw.path)) {
    const path = raw.path.map(lngLat).filter(Boolean);
    if (path.length >= 2) out.path = /** @type {[number, number][]} */ (path);
  }
  return out;
}

/**
 * 渡された行程を読む。**読めなかった区間は `issues` で知らせ、その区間だけ落とす。**
 * @param {unknown} raw
 * @returns {{ journey: Journey, issues: string[] }}
 */
export function parseJourney(raw) {
  const value = /** @type {any} */ (raw);
  if (!value || !Array.isArray(value.legs)) {
    return { journey: { title: "", legs: [] }, issues: ["行程（legs の並び）を読めません"] };
  }
  /** @type {Leg[]} */
  const legs = [];
  /** @type {string[]} */
  const issues = [];
  value.legs.forEach((/** @type {unknown} */ item, /** @type {number} */ i) => {
    const read = leg(item);
    if (read) legs.push(read);
    else issues.push(`${i + 1} 番目の区間は、出発か到着の名前と位置（lngLat）を読めないので描きません`);
  });
  return { journey: { title: text(value.title) ?? "", legs }, issues };
}

/**
 * 2 点を結ぶ、左へ膨らんだ弧（2 次ベジェ）。
 * @param {[number, number]} a @param {[number, number]} b
 * @returns {[number, number][]}
 */
function arc(a, b) {
  const k = Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180); // 経度の 1 度は緯度で縮む
  const dx = (b[0] - a[0]) * k;
  const dy = b[1] - a[1];
  const cx = (a[0] + b[0]) / 2 - (dy * ARC_BOW) / k;
  const cy = (a[1] + b[1]) / 2 + dx * ARC_BOW;
  /** @type {[number, number][]} */
  const points = [a];
  for (let i = 1; i < ARC_STEPS; i++) {
    const t = i / ARC_STEPS;
    const u = 1 - t;
    points.push([u * u * a[0] + 2 * u * t * cx + t * t * b[0], u * u * a[1] + 2 * u * t * cy + t * t * b[1]]);
  }
  points.push(b);
  return points;
}

/**
 * 区間の線。渡された `path` があればそれ、無ければ 2 点の直線。
 * **飛行機は弧にする**（直線だと地上の線と見分けにくい）。
 * @param {Leg} item
 * @returns {[number, number][]}
 */
export function legPath(item) {
  if (item.path) return item.path;
  if (item.mode === "plane") return arc(item.from.lngLat, item.to.lngLat);
  return [item.from.lngLat, item.to.lngLat];
}

/** @param {string} time */
function clock(time) {
  const [hours = "0", mins = "0"] = time.split(":");
  return Number(hours) * 60 + Number(mins);
}

/** 時刻の差（分）。**日をまたいだら 24 時間足す** @param {string} from @param {string} to */
function span(from, to) {
  const diff = clock(to) - clock(from);
  return diff < 0 ? diff + 24 * 60 : diff;
}

/**
 * 区間の所要（分）。時刻が両方あれば差、無ければ `minutes`。
 * @param {Leg} item
 * @returns {number | undefined}
 */
export function legMinutes(item) {
  if (item.from.time && item.to.time) return span(item.from.time, item.to.time);
  return item.minutes;
}

/**
 * 全体の所要と乗り換えの数。
 *
 * **時刻のある区間は、最初の出発から最後の到着まで**を数える（待ち時間も入る）。
 * その外側にある時刻の無い区間（最初の歩きなど）は `minutes` を足す。
 *
 * @param {readonly Leg[]} legs
 * @returns {{ minutes: number, transfers: number, rides: number }}
 */
export function journeyTotals(legs) {
  const rides = legs.filter((item) => !ON_FOOT.has(item.mode)).length;
  const first = legs.findIndex((item) => item.from.time);
  const last = legs.findLastIndex((item) => item.to.time);
  const start = legs[first]?.from.time;
  const end = legs[last]?.to.time;
  if (!start || !end || last < first) {
    return { minutes: legs.reduce((sum, item) => sum + (legMinutes(item) ?? 0), 0), transfers: Math.max(0, rides - 1), rides };
  }
  const outside = legs.reduce((sum, item, i) => (i < first || i > last ? sum + (legMinutes(item) ?? 0) : sum), 0);
  return { minutes: span(start, end) + outside, transfers: Math.max(0, rides - 1), rides };
}

/**
 * すべての区間が入る範囲 `[west, south, east, north]`。
 * @param {readonly Leg[]} legs
 * @returns {[number, number, number, number]}
 */
export function journeyBounds(legs) {
  const points = legs.flatMap(legPath);
  const lngs = points.map((point) => point[0]);
  const lats = points.map((point) => point[1]);
  return [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)];
}

/** 画面に出す言葉。**日本語と英語だけ持つ**（ほかの言語は英語で出す） */
const WORDS = {
  ja: {
    walk: "徒歩", train: "電車", subway: "地下鉄", bus: "バス", ropeway: "ケーブル・ロープウェイ", ferry: "船",
    car: "車", taxi: "タクシー", plane: "飛行機", other: "移動",
    minutes: (/** @type {number} */ n) => (n >= 60 ? `${Math.floor(n / 60)} 時間${n % 60 === 0 ? "" : ` ${n % 60} 分`}` : `${n} 分`),
    platform: (/** @type {string} */ station, /** @type {string} */ where) => `${station} ${where}から`,
    changes: (/** @type {number} */ n) => (n === 0 ? "乗り換えなし" : `乗り換え ${n} 回`),
  },
  en: {
    walk: "Walk", train: "Train", subway: "Subway", bus: "Bus", ropeway: "Cable car", ferry: "Ferry",
    car: "Car", taxi: "Taxi", plane: "Flight", other: "Move",
    minutes: (/** @type {number} */ n) => (n >= 60 ? `${Math.floor(n / 60)} h${n % 60 === 0 ? "" : ` ${n % 60} min`}` : `${n} min`),
    platform: (/** @type {string} */ station, /** @type {string} */ where) => `${where} at ${station}`,
    changes: (/** @type {number} */ n) => (n === 0 ? "no changes" : `${n} change${n === 1 ? "" : "s"}`),
  },
};

/** @param {string | null | undefined} lang */
function wordsFor(lang) {
  return lang === null || lang === undefined || lang === "ja" ? WORDS.ja : WORDS.en;
}

/**
 * 区間を画面の言葉にする。**見出し・所要・乗る前に知っておくこと**の 3 つ。
 * @param {Leg} item
 * @param {string | null | undefined} lang `<mmj-map lang>`（無ければ日本語）
 * @returns {{ mode: string, title: string, duration: string, details: string[] }}
 */
export function describeLeg(item, lang) {
  const words = wordsFor(lang);
  const mode = words[/** @type {keyof typeof WORDS.ja} */ (item.mode)];
  const minutes = legMinutes(item);
  /** @type {string[]} */
  const details = [];
  if (item.from.platform) details.push(words.platform(item.from.name, item.from.platform));
  if (item.board) details.push(item.board);
  if (item.note) details.push(item.note);
  return {
    mode: String(mode),
    title: item.line ?? String(mode),
    duration: minutes === undefined ? "" : words.minutes(minutes),
    details,
  };
}

/**
 * 全体の 1 行（「1 時間 35 分 · 乗り換え 2 回」）。
 * @param {{ minutes: number, transfers: number, rides?: number }} totals
 * @param {string | null | undefined} lang
 */
export function describeTotals(totals, lang) {
  const words = wordsFor(lang);
  return `${words.minutes(totals.minutes)} · ${words.changes(totals.transfers)}`;
}

/**
 * @typedef {{ name: string, lngLat: [number, number], arrive?: string, depart?: string, platform?: string }} StopRow
 * @typedef {{ stop: StopRow } | { leg: number }} JourneyRow
 */

/**
 * 並びの行（駅 → 区間 → 駅 → …）。**区間の終わりと次の始まりが同じ名前なら 1 行にまとめる。**
 *
 * まとめた行には、着いた時刻（`arrive`）と次に出る時刻（`depart`）の両方を持たせ、
 * 番線は**次に乗る側**を出す（乗り換えで知りたいのは、これから行くホーム）。
 * 名前が違えば（京都 → 京都駅前）、歩く区間が無くても 2 行に分ける。
 *
 * @param {readonly Leg[]} legs
 * @returns {JourneyRow[]}
 */
export function journeyRows(legs) {
  /** @type {JourneyRow[]} */
  const rows = [];
  legs.forEach((item, index) => {
    const last = rows.at(-1);
    const joined = last && "stop" in last && last.stop.name === item.from.name ? last.stop : null;
    /** @type {StopRow} */
    const start = joined ?? { name: item.from.name, lngLat: item.from.lngLat };
    if (item.from.time) start.depart = item.from.time;
    if (item.from.platform) start.platform = item.from.platform;
    if (!joined) rows.push({ stop: start });
    rows.push({ leg: index });
    /** @type {StopRow} */
    const end = { name: item.to.name, lngLat: item.to.lngLat };
    if (item.to.time) end.arrive = item.to.time;
    if (item.to.platform) end.platform = item.to.platform;
    rows.push({ stop: end });
  });
  return rows;
}

/**
 * 並びの駅だけ。
 * @param {readonly Leg[]} legs
 * @returns {StopRow[]}
 */
export function journeyStops(legs) {
  return journeyRows(legs).flatMap((row) => ("stop" in row ? [row.stop] : []));
}
