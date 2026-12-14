/**
 * GPS ログ（時刻つきの点の並び）を再生するための決めごと。**地図にも DOM にも触らない。**
 *
 * - **ログは導入する側が渡す**（D-001）。走った記録・配達の記録・山行の記録など、中身は問わない
 * - 読めるのは GeoJSON（線と `coordTimes`／`times`、または `time` の付いた点の集まり）と GPX
 * - 読めない点は落とし、残りで再生する。**再生できないときは、理由を言って断る**
 *
 * 画面は `track-player-dom.js`、地図に付けるのは `mmj-track.js`。
 */
import { distance } from "./walk.js";

/**
 * @typedef {[number, number]} LngLat
 * @typedef {{ coords: LngLat[], times: number[], cum: number[] }} Track
 *   `cum` は始まりからの道のり（m）。再生のたびに測り直さないために持つ
 */

/**
 * 添字で読む。**範囲の内側だけを読む所で使う**（トラックは 2 点以上しか作らない）。
 * 型の上で undefined を外すためだけのもの（`walk.js` と同じ）。
 * @template T @param {readonly T[]} list @param {number} index @returns {T}
 */
const nth = (list, index) => /** @type {T} */ (list[index]);

/** 選べる再生の倍率（実際の時間の何倍で流すか）。**切りのよい数だけ**にして、画面で読みやすくする */
export const TRACK_SPEEDS = Object.freeze([1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000]);

/** 倍率を自分で選ぶときに目指す、全体の再生時間（ms）。長すぎると見ない、短すぎると追えない */
const TARGET_PLAYBACK = 60_000;

/** 速さを測る幅（前後それぞれ ms）。GPS の点は揺れるので、1 区間だけで測ると数字が跳ねる */
const SPEED_WINDOW = 15_000;

/**
 * 時刻を ms に。ISO 8601 の文字か、ms の数。読めなければ NaN。
 * @param {unknown} value
 */
function toTime(value) {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim() !== "") return Date.parse(value);
  return Number.NaN;
}

/** @param {unknown} point @returns {point is LngLat} */
function isLngLat(point) {
  return (
    Array.isArray(point) &&
    point.length >= 2 &&
    Number.isFinite(point[0]) &&
    Number.isFinite(point[1]) &&
    Math.abs(point[0]) <= 180 &&
    Math.abs(point[1]) <= 90
  );
}

/**
 * 点と時刻の組を、時刻の順に並べて 1 本にする。読めない組は落とし、同じ時刻は先の 1 つだけ残す。
 * @param {Array<{ point: unknown, time: unknown }>} pairs
 * @returns {Track}
 */
function buildTrack(pairs) {
  // 並べ替えで同じ時刻の順が入れ替わらないよう、届いた順を添えておく
  const usable = pairs
    .map(({ point, time }, order) => ({ point, time: toTime(time), order }))
    .filter((pair) => isLngLat(pair.point) && Number.isFinite(pair.time))
    .sort((a, b) => a.time - b.time || a.order - b.order);

  /** @type {LngLat[]} */
  const coords = [];
  /** @type {number[]} */
  const times = [];
  for (const { point, time } of usable) {
    if (times.length > 0 && times[times.length - 1] === time) continue;
    const [lng, lat] = /** @type {LngLat} */ (point);
    coords.push([lng, lat]);
    times.push(time);
  }
  if (coords.length < 2) throw new Error("時刻の読める点が 2 つ以上要ります（再生するものがありません）");

  const cum = [0];
  for (let i = 1; i < coords.length; i++) cum.push(nth(cum, i - 1) + distance(nth(coords, i - 1), nth(coords, i)));
  return { coords, times, cum };
}

/**
 * 線の Feature から、点と時刻の組を取り出す。時刻は `coordTimes`（GPX を GeoJSON に直す道具の形）か `times`。
 * @param {any} feature
 */
function linePairs(feature) {
  const geometry = feature?.geometry;
  const props = feature?.properties ?? {};
  const times = props.coordTimes ?? props.times;
  if (!Array.isArray(times)) throw new Error("線に時刻がありません（properties.coordTimes か properties.times に、点ごとの時刻を入れてください）");
  if (geometry.type === "LineString") {
    return geometry.coordinates.map((/** @type {unknown} */ point, /** @type {number} */ i) => ({ point, time: times[i] }));
  }
  // 区切られたログ（GPX の trkseg が複数）。時刻も同じ形で区切られている
  return geometry.coordinates.flatMap((/** @type {unknown[]} */ part, /** @type {number} */ k) =>
    part.map((point, i) => ({ point, time: Array.isArray(times[k]) ? times[k][i] : undefined })),
  );
}

/**
 * GeoJSON から読む。線があれば最初の線を、無ければ `time` の付いた点の集まりを読む。
 * @param {any} data
 * @returns {Track}
 */
export function trackFromGeoJson(data) {
  const features = data?.type === "FeatureCollection" ? (data.features ?? []) : [data];
  const line = features.find((/** @type {any} */ f) => ["LineString", "MultiLineString"].includes(f?.geometry?.type));
  if (line) return buildTrack(linePairs(line));

  const points = features.filter((/** @type {any} */ f) => f?.geometry?.type === "Point");
  if (points.length === 0) throw new Error("線も点も見つかりません（GeoJSON の LineString か、time の付いた Point を渡してください）");
  return buildTrack(
    points.map((/** @type {any} */ f) => ({ point: f.geometry.coordinates, time: f.properties?.time ?? f.properties?.timestamp })),
  );
}

const TRKPT = /<trkpt\b([^>]*?)(?:\/>|>([\s\S]*?)<\/trkpt>)/g;

/** @param {string} attrs @param {string} name */
function attr(attrs, name) {
  const found = new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`).exec(attrs);
  return found ? Number(found[1]) : Number.NaN;
}

/**
 * GPX から読む。`<trkpt lat lon>` と、その中の `<time>`。**時刻の無い点は落とす。**
 * DOMParser を使わないのは、試験と Node でも同じに動かすため（GPX で要るのはこの 3 つだけ）。
 * @param {string} text
 * @returns {Track}
 */
export function trackFromGpx(text) {
  const pairs = [...text.matchAll(TRKPT)].map(([, attrs, body]) => ({
    point: [attr(attrs ?? "", "lon"), attr(attrs ?? "", "lat")],
    time: /<time>\s*([^<]+?)\s*<\/time>/.exec(body ?? "")?.[1],
  }));
  if (pairs.length === 0) throw new Error("GPX の中に trkpt がありません");
  return buildTrack(pairs);
}

/**
 * 届いた文字から読む。`<` で始まれば GPX、ほかは GeoJSON。
 * @param {string} text
 * @returns {Track}
 */
export function readTrack(text) {
  const head = text.trimStart();
  if (head.startsWith("<")) return trackFromGpx(head);
  return trackFromGeoJson(JSON.parse(head));
}

/**
 * その時刻を含む区間の番号（times[i] <= time < times[i+1]）。範囲の外は端の区間。
 * @param {Track} track @param {number} time
 */
function segmentAt(track, time) {
  const { times } = track;
  let low = 0;
  let high = times.length - 2;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (nth(times, mid) <= time) low = mid;
    else high = mid - 1;
  }
  return low;
}

/**
 * その時刻に居た所。点と点のあいだは、時刻の割合で補う。始まりより前は始まり、終わりより後は終わり。
 * @param {Track} track @param {number} time
 * @returns {{ lngLat: LngLat, index: number, fraction: number }}
 */
export function positionAt(track, time) {
  const { coords, times } = track;
  const last = coords.length - 1;
  if (!(time > nth(times, 0))) return { lngLat: nth(coords, 0), index: 0, fraction: 0 };
  if (time >= nth(times, last)) return { lngLat: nth(coords, last), index: last - 1, fraction: 1 };
  const index = segmentAt(track, time);
  const fraction = (time - nth(times, index)) / (nth(times, index + 1) - nth(times, index));
  const [a, b] = [nth(coords, index), nth(coords, index + 1)];
  return { lngLat: [a[0] + (b[0] - a[0]) * fraction, a[1] + (b[1] - a[1]) * fraction], index, fraction };
}

/**
 * その時刻までに通った線。最後の点は、補った今の位置。
 * @param {Track} track @param {number} time
 * @returns {LngLat[]}
 */
export function trailTo(track, time) {
  if (!(time > nth(track.times, 0))) return [nth(track.coords, 0)];
  const { lngLat, index, fraction } = positionAt(track, time);
  if (fraction >= 1) return track.coords.slice();
  return [...track.coords.slice(0, index + 1), lngLat];
}

/**
 * その時刻の速さ（km/h）。前後 15 秒の**2 点のあいだの直線**で測る。終わったあとは 0。
 * 点をたどった道のりで測らないのは、GPS の揺れのぶん道のりが伸び、止まっていても歩いて見えるため
 * （見本のログで、時速 4.5km の散歩が 6.5km と出た）。
 * @param {Track} track @param {number} time
 */
export function speedAt(track, time) {
  const { start, end } = trackSpan(track);
  if (time >= end) return 0;
  const from = Math.max(start, time - SPEED_WINDOW);
  const to = Math.min(end, time + SPEED_WINDOW);
  if (to <= from) return 0;
  const moved = distance(positionAt(track, from).lngLat, positionAt(track, to).lngLat);
  return (moved / ((to - from) / 1000)) * 3.6;
}

/**
 * ログの始まりと終わりの時刻（ms）、長さ（ms）、道のり（m）。
 * @param {Track} track
 */
export function trackSpan(track) {
  const start = nth(track.times, 0);
  const end = nth(track.times, track.times.length - 1);
  return { start, end, duration: end - start, meters: nth(track.cum, track.cum.length - 1) };
}

/**
 * 経った時間を「分:秒」に。1 時間を超えたら「時:分:秒」。
 * @param {number} ms
 */
export function formatClock(ms) {
  const total = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}

/**
 * 全体がおよそ 1 分で流れる倍率を、用意した倍率から選ぶ。
 * @param {number} durationMs ログの長さ
 */
export function autoSpeed(durationMs) {
  const wanted = durationMs / TARGET_PLAYBACK;
  return TRACK_SPEEDS.find((speed) => speed >= wanted) ?? nth(TRACK_SPEEDS, TRACK_SPEEDS.length - 1);
}

/**
 * 1 段速く（+1）・遅く（-1）。端では止まる。用意に無い倍率からは、近い側の段へ寄る。
 * @param {number} speed @param {1 | -1} step
 */
export function nextSpeed(speed, step) {
  if (step > 0) return TRACK_SPEEDS.find((s) => s > speed) ?? nth(TRACK_SPEEDS, TRACK_SPEEDS.length - 1);
  return TRACK_SPEEDS.toReversed().find((s) => s < speed) ?? nth(TRACK_SPEEDS, 0);
}
