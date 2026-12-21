/**
 * 道案内の線に「向き」「順番」「重なりのずらし」を足す判断。**ここは純粋関数**
 * （地図に触るのは `mmj-route.js`、層の組み立ては `route.js`）。
 *
 * 導入先から次の 3 つを指摘されて入れた（2026-12-21）。名札（`ends`）と角の吹き出し（`steps`）を
 * 全部付けても、**線そのものに向きが無く**、どちらへ歩くのかは名札を探さないと分からなかった。
 *
 *   1. 進む向きが一目で分からない        → `arrowImage`（線の上に並べる矢印）
 *      曲がる順番が分からない            → `numberStops`（角の案内に 1, 2, 3）
 *   2. 行って戻る区間が 1 本に重なる      → `retraces` / `sideOffset`（進む向きの右へずらす）
 *   3. 2 本の経路が重なる                → `sideOffset`（`offset` 属性。負で左へ）
 *
 * **ずらしは MapLibre の `line-offset` に任せる。**`line-offset` は線の進む向きに対して右が正なので、
 * 同じ道を行きと帰りで通ると、**行きは片側、帰りは反対側へ自然に分かれる**。
 * 座標を作り直す必要が無く、拡大・縮小しても画面の上で同じ幅のまま並ぶ。
 */
import { routeLines } from "./walk.js";

/** @typedef {[number, number]} LngLat */

/** 線の縁取りの既定の色（`route.js` の `ROUTE_DEFAULTS.casingColor`）。**循環 import を避けて値を写す** */
const CASING = "#111418";

/** 縁取りは本体より何 px 太いか（`route.js` の `ROUTE_DEFAULTS.casingExtra`） */
const CASING_EXTRA = 4;

/** 「同じ道」とみなす近さ（m）。**道幅の内側**。隣の道（10m 以上離れる）を巻き込まない */
const SAME_ROAD = 4;

/** 「逆向き」とみなす向きの差。cos が -0.8 より小さい（約 143 度より開いている） */
const OPPOSITE = -0.8;

/** 1 度あたりの距離（m）。歩く距離では平面とみなして足りる（`follow.js` と同じ考え方） */
const M_PER_DEG = 111_320;

/**
 * 同じ道を**逆向きに**戻る区間があるか。
 *
 * **同じ向きにもう一度通るのは数えない。**ずらしても同じ側へ寄るので分かれず、
 * ずらすだけ線が道から外れて見える。そちらは矢印で向きが読める。
 *
 * @param {any} data GeoJSON
 * @returns {boolean}
 */
export function retraces(data) {
  /** @type {{ a: LngLat, b: LngLat }[]} */
  const segments = [];
  for (const points of routeLines(data)) {
    for (let i = 1; i < points.length; i += 1) {
      segments.push({ a: /** @type {LngLat} */ (points[i - 1]), b: /** @type {LngLat} */ (points[i]) });
    }
  }
  if (segments.length < 2) return false;
  const origin = segments[0]?.a ?? [0, 0];
  const scale = Math.cos((origin[1] * Math.PI) / 180);
  /** @param {LngLat} p @returns {[number, number]} */
  const local = (p) => [(p[0] - origin[0]) * M_PER_DEG * scale, (p[1] - origin[1]) * M_PER_DEG];
  const flat = segments.map(({ a, b }) => ({ a: local(a), b: local(b) }));

  for (let j = 1; j < flat.length; j += 1) {
    const later = /** @type {{ a: [number, number], b: [number, number] }} */ (flat[j]);
    const mid = /** @type {[number, number]} */ ([(later.a[0] + later.b[0]) / 2, (later.a[1] + later.b[1]) / 2]);
    for (let i = 0; i < j; i += 1) {
      const earlier = /** @type {{ a: [number, number], b: [number, number] }} */ (flat[i]);
      if (distanceToSegment(mid, earlier.a, earlier.b) > SAME_ROAD) continue;
      if (cosBetween(earlier, later) < OPPOSITE) return true;
    }
  }
  return false;
}

/**
 * 線をずらす幅（px）。**正が進む向きの右、負が左。**
 *
 * - 属性に読める数があれば、その値（`0` で、戻る区間があってもずらさない）
 * - 無ければ、戻る区間があるときだけ**縁取りの半分**——行きと帰りが縁で接して 2 本に並ぶ
 * - 戻る区間が無ければ 0（**いままでの線のまま**）
 *
 * @param {{ attribute: string | null, width: number, retraced: boolean }} input
 * @returns {number}
 */
export function sideOffset({ attribute, width, retraced }) {
  const text = typeof attribute === "string" ? attribute.trim() : "";
  const given = text === "" ? Number.NaN : Number(text);
  if (Number.isFinite(given)) return given;
  return retraced ? (width + CASING_EXTRA) / 2 : 0;
}

/**
 * 線の上に並べる矢印（`>` の形）。**右を指す**——MapLibre は線に沿って置く記号の右を、
 * 線の進む向きへ回す（`symbol-placement: line`）。
 *
 * **画像を持たずに描く。**スプライトはスタイルごとに違い、導入先の自前スタイルには無い。
 * 画素を作って `addImage` へ渡せば、どのスタイルでも出る。
 *
 * **線より大きく描き、線の色で縁を付ける。**線の幅（6px）に収めると小さすぎて模様に見え、
 * はみ出した所が暗い縁取りと溶けて、**矢印が切れ込みにしか見えなかった**（手元で撮って確かめた）。
 *
 * @param {{ size: number, color: string, rim?: string, pixelRatio?: number }} input
 *   `size` は画面の px。`color` は矢印、`rim` はその縁（線の色）。`rim` が無ければ縁なし
 * @returns {{ width: number, height: number, data: Uint8ClampedArray }}
 */
export function arrowImage({ size, color, rim, pixelRatio = 1 }) {
  const side = Math.max(1, Math.round(size * pixelRatio));
  const data = new Uint8ClampedArray(side * side * 4);
  const ink = readRgb(color) ?? [255, 255, 255];
  const edge = rim === undefined ? null : readRgb(rim);
  const samples = 4; // 縁をなめらかにする（1 画素を 4×4 で数える）
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      let inner = 0;
      let outer = 0;
      for (let sy = 0; sy < samples; sy += 1) {
        for (let sx = 0; sx < samples; sx += 1) {
          const u = (x + (sx + 0.5) / samples) / side;
          const v = (y + (sy + 0.5) / samples) / side;
          if (insideChevron(u, v, 0)) inner += 1;
          else if (edge !== null && insideChevron(u, v, RIM)) outer += 1;
        }
      }
      const total = samples * samples;
      // 中は矢印の色、縁は線の色。**境目は割合で混ぜる**（どちらかに丸めると段が付く）
      const mix = inner + outer === 0 ? 0 : inner / (inner + outer);
      const i = (y * side + x) * 4;
      for (let c = 0; c < 3; c += 1) {
        data[i + c] = Math.round((ink[c] ?? 0) * mix + (edge?.[c] ?? 0) * (1 - mix));
      }
      data[i + 3] = Math.round(((inner + outer) / total) * 255);
    }
  }
  return { width: side, height: side, data };
}

/** 縁の太さ（正方形の辺に対する割合） */
const RIM = 0.12;

/**
 * `>` の形（0〜1 の正方形の中）。**上下で対称**。腕の太さは 0.26——線の上で潰れず、角が読める。
 * `grow` だけ外へ太らせる（縁を描くため）。
 * @param {number} u 右向き @param {number} v 下向き @param {number} grow
 */
function insideChevron(u, v, grow) {
  const dy = Math.abs(v - 0.5);
  if (dy > 0.3 + grow) return false;
  // 先（右の真ん中）から斜めに戻る 2 本の腕。腕の左の縁と右の縁のあいだ
  const right = 0.72 - dy * 1.1 + grow * 1.5;
  const left = right - 0.26 - grow * 3;
  return u >= left && u <= right;
}

/**
 * 印（矢印・番号）の色。**下の色との対比が大きいほう**を、暗い縁取りの色と白から選ぶ。
 * **新しい色は作らない**——どちらも既に地図の上にある色（線の縁取りの既定・吹き出しの白）。
 *
 * @param {string} color 下の色（線・丸の塗り）
 * @returns {"#111418" | "#FFFFFF"}
 */
export function inkOn(color) {
  const under = relativeLuminance(color);
  if (under === null) return "#FFFFFF";
  const dark = relativeLuminance(CASING) ?? 0;
  const onWhite = 1.05 / (under + 0.05);
  const onDark = (under + 0.05) / (dark + 0.05);
  return onDark >= onWhite ? "#111418" : "#FFFFFF";
}

/** 番号の丸を 1 つにまとめる近さ（m）。**同じ角に 2 度来た**とき、丸が重なって片方が隠れる */
const SAME_STOP = 8;

/**
 * @typedef {{ lngLat: LngLat, text: string, image: string | null }} Step
 * @typedef {{ lngLat: LngLat, image: string | null, numbers: number[], texts: string[] }} NumberedStop
 */

/**
 * 角の案内に、**歩く順の番号**を振り、同じ角のものを 1 つにまとめる。
 *
 * - **線の形から作った案内（`auto`）は、線の上で前に戻らない。**作った順が歩く順なので、
 *   前の案内より先の辺へだけ寄せる。行って戻る線では、同じ角が 2 度出てくる——
 *   近い辺へ寄せるだけだと、2 度目も 1 度目の場所の番号になる
 * - 書いた案内（`written`）は、いちばん近い所へ寄せる（どこに書くかは置く側の自由）
 * - 同じ角（8m 以内）に 2 つ以上来たら、**1 つの丸に「1・2」**。重ねると下の番号が読めない
 *
 * @param {import("./follow.js").Track | null} track
 * @param {readonly Step[]} written
 * @param {readonly Step[]} auto
 * @returns {NumberedStop[]} 番号の小さい順
 */
export function numberStops(track, written, auto) {
  /** @type {{ step: Step, at: number, order: number }[]} */
  const placed = [];
  written.forEach((step, order) => placed.push({ step, at: track ? snapAfter(track, step.lngLat, 0) : order, order }));
  let floor = 0;
  auto.forEach((step, i) => {
    const at = track ? snapAfter(track, step.lngLat, floor) : written.length + i;
    floor = at;
    placed.push({ step, at, order: written.length + i });
  });
  placed.sort((a, b) => a.at - b.at || a.order - b.order);

  /** @type {NumberedStop[]} */
  const stops = [];
  placed.forEach(({ step }, rank) => {
    const same = stops.find((stop) => planeDistance(stop.lngLat, step.lngLat) <= SAME_STOP);
    if (same) {
      same.numbers.push(rank + 1);
      same.texts.push(step.text);
      same.image ??= step.image;
      return;
    }
    stops.push({ lngLat: step.lngLat, image: step.image, numbers: [rank + 1], texts: [step.text] });
  });
  return stops;
}

/**
 * 線の上の、`floor` より先でいちばん近い所の距離（m・線に沿って）。
 * **同じ近さなら先の辺を取らない**（`follow.js` の `snapToRoute` と同じ）。
 *
 * @param {import("./follow.js").Track} track @param {LngLat} lngLat @param {number} floor
 */
function snapAfter(track, lngLat, floor) {
  const scale = Math.cos((lngLat[1] * Math.PI) / 180) * M_PER_DEG;
  /** @param {LngLat} p @returns {[number, number]} */
  const local = (p) => [(p[0] - lngLat[0]) * scale, (p[1] - lngLat[1]) * M_PER_DEG];
  let best = { at: floor, offset: Number.POSITIVE_INFINITY };
  for (let i = 1; i < track.points.length; i += 1) {
    const endAt = /** @type {number} */ (track.along[i]);
    if (endAt < floor) continue;
    const startAt = /** @type {number} */ (track.along[i - 1]);
    const a = local(/** @type {LngLat} */ (track.points[i - 1]));
    const b = local(/** @type {LngLat} */ (track.points[i]));
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const length2 = dx * dx + dy * dy;
    const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dy) / length2));
    const at = Math.max(floor, startAt + (endAt - startAt) * t);
    const offset = Math.hypot(a[0] + dx * t, a[1] + dy * t);
    if (offset < best.offset - 0.01) best = { at, offset };
  }
  return best.at;
}

/** 近い 2 点の距離（m）。平面とみなす @param {LngLat} a @param {LngLat} b */
function planeDistance(a, b) {
  const scale = Math.cos((a[1] * Math.PI) / 180);
  return Math.hypot((b[0] - a[0]) * M_PER_DEG * scale, (b[1] - a[1]) * M_PER_DEG);
}

/** @param {[number, number]} p @param {[number, number]} a @param {[number, number]} b */
function distanceToSegment(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length2 = dx * dx + dy * dy;
  const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length2));
  return Math.hypot(p[0] - (a[0] + dx * t), p[1] - (a[1] + dy * t));
}

/** @param {{ a: [number, number], b: [number, number] }} s @param {{ a: [number, number], b: [number, number] }} t */
function cosBetween(s, t) {
  const ux = s.b[0] - s.a[0];
  const uy = s.b[1] - s.a[1];
  const vx = t.b[0] - t.a[0];
  const vy = t.b[1] - t.a[1];
  const lengths = Math.hypot(ux, uy) * Math.hypot(vx, vy);
  if (lengths === 0) return 0;
  return (ux * vx + uy * vy) / lengths;
}

/**
 * WCAG の相対輝度。読めない値は `null`。
 * @param {string} color
 */
function relativeLuminance(color) {
  const rgb = readRgb(color);
  if (rgb === null) return null;
  const [r, g, b] = rgb.map((value) => {
    const c = value / 255;
    return c <= 0.039_28 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

/**
 * `#rgb` / `#rrggbb` を 0〜255 の 3 つ組へ。読めなければ `null`。
 * @param {string} color
 * @returns {[number, number, number] | null}
 */
function readRgb(color) {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color ?? "")?.[1];
  if (hex === undefined) return null;
  const full = hex.length === 3 ? [...hex].map((c) => c + c) : [hex.slice(0, 2), hex.slice(2, 4), hex.slice(4, 6)];
  const [r, g, b] = full.map((pair) => Number.parseInt(pair, 16));
  return [r ?? 0, g ?? 0, b ?? 0];
}
