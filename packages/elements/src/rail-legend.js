/**
 * 路線色の凡例と、線ごとの駅の並び。**DOM を触らない**（並べ方・見せ方は頁の側）。
 *
 * - `legendFrom` — 地図に出ている線のうち、**路線色の表にある線だけ**を 1 行ずつ
 * - `focusLayer` — 押した線だけを太く描く層
 * - `stationsAlong` — 線の近くにある駅を、端から端の順に
 *
 * **駅のデータを別に持たない。**線も駅も、地図と同じタイルから拾う。
 */
import { RAIL_LINES } from "./rail-colors.js";

/** 線から何 m までの駅を「その線の駅」とみなすか。ホームは線路の脇にあり、大きい駅では 100m を超える */
const STATION_NEAR = 150;
/** 同じ名前の駅を 1 つにまとめる距離（m）。タイルの境で同じ駅が 2 回出る */
const SAME_STATION = 300;

/**
 * @typedef {{ match: string, color: string, key?: string, exact?: boolean, operator?: string }} TableLine
 * @typedef {{ label: string, color: string, operator: string, key: string, matches: string[] }} LegendEntry
 * @typedef {{ name: string, lngLat: [number, number] }} Station
 */

/** @param {TableLine} line @param {Record<string, unknown>} props */
function hits(line, props) {
  const name = String(props?.[line.key ?? "name:ja"] ?? "");
  return line.exact === true ? name === line.match : name.includes(line.match);
}

/**
 * 地図に出ている線から、凡例の行を作る。**並びは表の順**（同じ会社が並ぶ）。
 *
 * 同じ色で、名前が片方を含むもの（「1호선」と「서울 지하철 1호선」）は 1 行にまとめる。
 * **色が同じでも名前が別なら分ける**（近鉄の難波線と奈良線は同じ色の別の線）。
 *
 * @param {readonly { properties?: Record<string, unknown> }[]} features `rail` の線（`querySourceFeatures` の返り）
 * @param {readonly TableLine[]} [lines]
 * @returns {LegendEntry[]}
 */
export function legendFrom(features, lines = RAIL_LINES) {
  const present = lines.filter((line) => features.some((feature) => hits(line, feature.properties ?? {})));
  /** @type {LegendEntry[]} */
  const legend = [];
  for (const line of present) {
    const key = line.key ?? "name:ja";
    const same = legend.find(
      (entry) =>
        entry.color === line.color &&
        entry.key === key &&
        entry.matches.some((match) => match.includes(line.match) || line.match.includes(match)),
    );
    if (same) {
      same.matches.push(line.match);
      continue;
    }
    legend.push({ label: line.match, color: line.color, operator: line.operator ?? "", key, matches: [line.match] });
  }
  return legend;
}

/**
 * 押した線だけを太く描く層。**`rail` の層の上に足す**（元の層は変えない）。
 *
 * @param {LegendEntry} entry
 * @param {{ source: string, id?: string, width?: number }} options `source` は `rail` の層と同じ source
 */
export function focusLayer(entry, { source, id = "mmj-rail-focus", width = 6 }) {
  const name = ["coalesce", ["get", entry.key], ""];
  return {
    id,
    type: "line",
    source,
    "source-layer": "roads",
    filter: ["all", ["==", ["get", "kind"], "rail"], ["any", ...entry.matches.map((match) => ["in", match, name])]],
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": entry.color, "line-width": width },
  };
}

/**
 * 点 p から線分 a-b までの距離（m）。**狭い範囲なので平面で測る**（1km で誤差は 1m 未満）。
 * @param {number[]} p @param {number[]} a @param {number[]} b
 */
function toSegment(p, a, b) {
  const k = Math.cos(((p[1] ?? 0) * Math.PI) / 180) * 111_320;
  const ax = ((a[0] ?? 0) - (p[0] ?? 0)) * k;
  const ay = ((a[1] ?? 0) - (p[1] ?? 0)) * 110_540;
  const bx = ((b[0] ?? 0) - (p[0] ?? 0)) * k;
  const by = ((b[1] ?? 0) - (p[1] ?? 0)) * 110_540;
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len));
  return Math.hypot(ax + t * dx, ay + t * dy);
}

/** @param {number[]} a @param {number[]} b */
function between(a, b) {
  return toSegment(a, b, b);
}

/** @param {readonly number[][][]} parts @param {[number, number]} point */
function nearLine(parts, point) {
  for (const part of parts) {
    for (let i = 0; i < part.length - 1; i++) {
      if (toSegment(point, /** @type {number[]} */ (part[i]), /** @type {number[]} */ (part[i + 1])) <= STATION_NEAR) return true;
    }
  }
  return false;
}

/**
 * 並べ終えた駅の最後から、一番近い駅の番号。
 * @param {Station} last @param {readonly Station[]} rest
 */
function nearestIndex(last, rest) {
  let best = 0;
  for (let i = 1; i < rest.length; i++) {
    const here = /** @type {Station} */ (rest[i]);
    const kept = /** @type {Station} */ (rest[best]);
    if (between(last.lngLat, here.lngLat) < between(last.lngLat, kept.lngLat)) best = i;
  }
  return best;
}

/**
 * 線の近くにある駅を、**端から順に**並べる。
 *
 * タイルの線はタイルごとに切れて届き、向きも揃っていないので、線をつないで測らない。
 * **中心から一番遠い駅を端とみなし、そこから近い駅へ順にたどる。**
 * 環状線は、どこかの駅から一周する順になる。
 *
 * @param {readonly number[][][]} parts 線の座標（`LineString` の座標の並び）
 * @param {readonly Station[]} stations
 * @returns {Station[]}
 */
export function stationsAlong(parts, stations) {
  if (parts.every((part) => part.length < 2)) return [];
  /** @type {Station[]} */
  const on = [];
  for (const station of stations) {
    if (!nearLine(parts, station.lngLat)) continue;
    if (on.some((kept) => kept.name === station.name && between(kept.lngLat, station.lngLat) <= SAME_STATION)) continue;
    on.push(station);
  }
  if (on.length < 2) return on;

  const center = [
    on.reduce((sum, s) => sum + s.lngLat[0], 0) / on.length,
    on.reduce((sum, s) => sum + s.lngLat[1], 0) / on.length,
  ];
  const rest = [...on].sort((a, b) => between(b.lngLat, center) - between(a.lngLat, center));
  const ordered = rest.splice(0, 1);
  while (rest.length > 0) {
    ordered.push(...rest.splice(nearestIndex(/** @type {Station} */ (ordered.at(-1)), rest), 1));
  }
  return ordered;
}
