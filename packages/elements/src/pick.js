/**
 * 地図の上の点や線を、**キーボードで選ぶための一覧**の決めごと（DOM を触らない）。
 *
 * 点や線は canvas の上の絵なので、Tab では 1 つも届かない。マウスと指でしか開けなかった
 * （1.0 の条件 5）。そこで「いま見えているもの」を名前の一覧にし、Enter で押したときと
 * 同じものを開く。一覧を組むのがここ、画面に出すのが `pick-dom.js`。
 *
 * @typedef {{ type: string, coordinates: any }} Geometry
 * @typedef {{ id?: string | number, geometry: Geometry | null, properties?: any }} Feature
 * @typedef {{ key: string, label: string, lngLat: [number, number], feature: Feature }} PickEntry
 */

/**
 * 一覧に出す数の上限。**繁華街では 500m に 700 軒ある**（`mmj-nearby.js`）。
 * 全部並べると、Tab で目当てまで届かない。近い順に、この数まで
 */
export const PICK_LIMIT = 30;

/**
 * 経度の 1 度の短さを緯度で直した、2 点の近さ（比べるだけなので平方のまま）。
 * @param {[number, number]} a @param {[number, number]} b
 */
function closeness(a, b) {
  const shrink = Math.cos(((a[1] + b[1]) / 2) * (Math.PI / 180));
  const dx = (a[0] - b[0]) * shrink;
  const dy = a[1] - b[1];
  return dx * dx + dy * dy;
}

/** @param {any} value @returns {value is [number, number]} */
function isLngLat(value) {
  return Array.isArray(value) && Number.isFinite(value[0]) && Number.isFinite(value[1]);
}

/**
 * 吹き出しを立てる場所。点はその点、線は**地図の真ん中に一番近い頂点**
 * （線の端に立てると、画面の外に出ることがある）。
 *
 * **置けない形は null。**[0, 0] へ置くと、海の上に出て間違いだと気づきにくい。
 *
 * @param {Geometry | null | undefined} geometry
 * @param {[number, number]} center
 * @returns {[number, number] | null}
 */
export function anchorOf(geometry, center) {
  if (!geometry) return null;
  if (geometry.type === "Point") return isLngLat(geometry.coordinates) ? geometry.coordinates : null;
  /** @type {any[]} */
  let vertices = [];
  if (geometry.type === "LineString") vertices = geometry.coordinates ?? [];
  else if (geometry.type === "MultiLineString") vertices = (geometry.coordinates ?? []).flat();
  /** @type {[number, number] | null} */
  let best = null;
  for (const vertex of vertices) {
    if (!isLngLat(vertex)) continue;
    if (best === null || closeness(vertex, center) < closeness(best, center)) best = vertex;
  }
  return best;
}

/**
 * 地図に描かれているものから、選ぶ一覧を作る。**近い順・同じものは 1 回だけ。**
 *
 * - タイルの境目で、1 本の線が何切れにも分かれて返る。**id が同じなら 1 つにまとめる**
 * - id が無いものは、名前と場所でまとめる（同じ名前のコンビニが 2 軒あっても 2 行）
 * - **名前の無いものは出さない。**読み上げても何のことか分からない行になる
 * - 受け取った配列は変えない
 *
 * @param {Feature[]} features
 * @param {{ labelOf: (feature: Feature) => unknown, center: [number, number], limit?: number }} options
 * @returns {PickEntry[]}
 */
export function pickEntries(features, { labelOf, center, limit = PICK_LIMIT }) {
  /** @type {Map<string, PickEntry & { closeness: number }>} */
  const seen = new Map();
  for (const feature of features) {
    const raw = labelOf(feature);
    const label = raw === null || raw === undefined ? "" : String(raw).trim();
    if (label === "") continue;
    const lngLat = anchorOf(feature.geometry, center);
    if (lngLat === null) continue;
    const key = feature.id !== undefined && feature.id !== null ? `id:${feature.id}` : `at:${label}@${lngLat.join(",")}`;
    const near = closeness(lngLat, center);
    const before = seen.get(key);
    // 切れ端のうち、真ん中に近いほうに吹き出しを立てる
    if (before && before.closeness <= near) continue;
    seen.set(key, { key, label, lngLat, feature, closeness: near });
  }
  return [...seen.values()]
    .sort((a, b) => a.closeness - b.closeness || a.label.localeCompare(b.label))
    .slice(0, limit)
    .map(({ key, label, lngLat, feature }) => ({ key, label, lngLat, feature }));
}

/** 一覧の見出し。**何の一覧かを名詞で言う**（「店」「線」） @param {string} noun */
export function pickTitle(noun) {
  return `地図の上の${noun}を選ぶ`;
}

/** 見えている範囲に 1 つも無いとき。**空の箱を出さず、どうすれば出るかを言う** @param {string} noun */
export function pickEmptyText(noun) {
  return `いま見えている範囲に${noun}はありません。地図を動かすか、近づいてください`;
}
