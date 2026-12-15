/**
 * 国や地域の上に置く小さなグラフ（`<mmj-chart>`）の判断。DOM は触らない。
 *
 * **数も色も導入する側が渡す。**ここが決めるのは、どこに置くか・どれだけの大きさで描くか・
 * 重なったときにどれを残すか、だけ。
 */

/**
 * カンマで区切った並びを読む。前後の空白と空の項目は捨てる。
 * @param {string | null | undefined} value
 * @returns {string[]}
 */
export function parseList(value) {
  if (typeof value !== "string") return [];
  return value
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part !== "");
}

/**
 * 数として読めれば数、読めなければ null（**0 と取り違えない**）。
 * CSV から来た `"1200"` も数として読む。
 * @param {unknown} value
 * @returns {number | null}
 */
function readValue(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string" || value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * 外周の輪の面積（符号つき）と重心。
 * @param {number[][]} ring
 * @returns {{ area: number, center: [number, number] } | undefined}
 */
function ringCentroid(ring) {
  let twiceArea = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < ring.length - 1; i += 1) {
    const [x0 = 0, y0 = 0] = /** @type {number[]} */ (ring[i]);
    const [x1 = 0, y1 = 0] = /** @type {number[]} */ (ring[i + 1]);
    const cross = x0 * y1 - x1 * y0;
    twiceArea += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }
  if (twiceArea === 0) return undefined;
  return { area: Math.abs(twiceArea / 2), center: [cx / (3 * twiceArea), cy / (3 * twiceArea)] };
}

/**
 * グラフを置く場所。
 *
 * - 点はその場所
 * - `atKeys`（例 `["LABEL_X", "LABEL_Y"]`）が数として読めれば、形より先にそれを使う。
 *   国の形の重心は海の上や隣の国に落ちることがあるので、**データ側の代表点があればそちらが正しい**
 * - 面は、いちばん大きい面の重心（島の多い国が、小さい島の側へ引っ張られない）
 * - それ以外は置かない（**0,0 の海の上へ出さない**）
 *
 * @param {any} feature
 * @param {string[]} [atKeys]
 * @returns {[number, number] | undefined}
 */
export function anchorOf(feature, atKeys = []) {
  const properties = feature?.properties ?? {};
  if (atKeys.length === 2) {
    const lng = readValue(properties[/** @type {string} */ (atKeys[0])]);
    const lat = readValue(properties[/** @type {string} */ (atKeys[1])]);
    if (lng !== null && lat !== null) return [lng, lat];
  }

  const geometry = feature?.geometry;
  if (!geometry) return undefined;
  if (geometry.type === "Point") {
    const [lng, lat] = geometry.coordinates ?? [];
    return typeof lng === "number" && typeof lat === "number" ? [lng, lat] : undefined;
  }

  /** @type {number[][][]} */
  let polygons = [];
  if (geometry.type === "Polygon") polygons = [geometry.coordinates?.[0] ?? []];
  else if (geometry.type === "MultiPolygon") {
    polygons = (geometry.coordinates ?? []).map((/** @type {number[][][]} */ polygon) => polygon[0] ?? []);
  }

  let best;
  for (const ring of polygons) {
    const found = ringCentroid(ring);
    if (found && (best === undefined || found.area > best.area)) best = found;
  }
  return best?.center;
}

/**
 * @typedef {{ key: string, label: string, color: string, value: number | null }} ChartValue
 * @typedef {{ at: [number, number], name: string, total: number, values: ChartValue[] }} ChartItem
 */

/**
 * GeoJSON から、描くグラフの並びを組む。
 *
 * - **色は導入する側が渡す。**足りなければ組まない（MMJ が色を作らない）
 * - **数が 1 つも無いもの・場所が無いものは描かない。**0 の棒を描くと「0 人」と読まれる
 * - 一部だけ欠けた値は null のまま持つ
 *
 * @param {any} collection
 * @param {{ keys: string[], colors: string[], labels?: string[], nameKey?: string, atKeys?: string[] }} options
 * @returns {ChartItem[]}
 */
export function buildChartItems(collection, options) {
  const { keys, colors, labels = [], nameKey = "name", atKeys = [] } = options;
  if (keys.length === 0) throw new Error("keys に、描く値の名前を 1 つ以上書いてください");
  if (colors.length < keys.length) {
    throw new Error(`colors が足りません（値は ${keys.length} つ、色は ${colors.length} つ）`);
  }

  /** @type {ChartItem[]} */
  const items = [];
  for (const feature of collection?.features ?? []) {
    const at = anchorOf(feature, atKeys);
    if (at === undefined) continue;
    const properties = feature.properties ?? {};
    const values = keys.map((key, index) => ({
      key,
      label: labels[index] ?? key,
      color: /** @type {string} */ (colors[index]),
      value: readValue(properties[key]),
    }));
    if (values.every((entry) => entry.value === null)) continue;
    // 重なりの順に使う合計。**正の値だけを足す**（負の値で順が狂わない）
    const total = values.reduce((sum, entry) => sum + Math.max(0, entry.value ?? 0), 0);
    items.push({ at, name: String(properties[nameKey] ?? ""), total, values });
  }
  return items;
}

/**
 * 棒の高さ（px）。**全部のグラフで同じ物差し**（`max`）を使う。
 * 国ごとに伸ばすと、小さい国の棒が大きい国と同じ高さになって、比べられなくなる。
 *
 * - 欠けた値・負の値・物差しが 0 のときは null（描かずに空ける）
 * - 小さくても値があれば 1px は描く（有るのに見えないのは、無いのと区別できない）
 * - 物差しを超えた値は枠の高さで止める
 *
 * @param {(number | null)[]} values
 * @param {number} max
 * @param {number} size
 * @returns {(number | null)[]}
 */
export function barHeights(values, max, size) {
  return values.map((value) => {
    if (value === null || value < 0 || !(max > 0)) return null;
    if (value === 0) return 0;
    // **物差しを超えた値は枠の高さで止める。**はみ出すと切れて、上限ちょうどに見える（印は描く側で付ける）
    return Math.min(size, Math.max(1, Math.round((value / max) * size)));
  });
}

/**
 * 円グラフの切り方。0〜1 の割合で、12 時から時計回り。
 * 欠けた値・0・負の値は切らない。
 *
 * @param {{ color: string, value: number | null }[]} values
 * @returns {{ color: string, start: number, end: number }[]}
 */
export function pieSlices(values) {
  const usable = values.filter((entry) => entry.value !== null && entry.value > 0);
  const total = usable.reduce((sum, entry) => sum + /** @type {number} */ (entry.value), 0);
  if (!(total > 0)) return [];
  let start = 0;
  return usable.map((entry) => {
    const end = start + /** @type {number} */ (entry.value) / total;
    const slice = { color: entry.color, start, end };
    start = end;
    return slice;
  });
}

/**
 * **大きい順に置き、重なるものは隠す。**引いたときに国のグラフが団子にならないように。
 * 辺が触れているだけなら重なりではない。
 *
 * @param {{ id: string, x: number, y: number, width: number, height: number, priority: number }[]} boxes
 * @param {number} [gap] あいだを空ける幅（px）
 * @returns {Set<string>} 出すものの id
 */
export function placeWithoutOverlap(boxes, gap = 0) {
  const ordered = boxes.toSorted((a, b) => b.priority - a.priority);
  /** @type {typeof boxes} */
  const placed = [];
  for (const box of ordered) {
    const hits = placed.some(
      (other) =>
        box.x < other.x + other.width + gap &&
        other.x < box.x + box.width + gap &&
        box.y < other.y + other.height + gap &&
        other.y < box.y + box.height + gap,
    );
    if (!hits) placed.push(box);
  }
  return new Set(placed.map((box) => box.id));
}

const numberFormat = new Intl.NumberFormat("ja-JP");

/**
 * 読み上げる文。凡例と同じ名前で値を読む（色だけでは、見えない人に伝わらない）。
 * @param {ChartItem} item
 * @param {string} [unit]
 */
export function describeItem(item, unit = "") {
  const suffix = unit === "" ? "" : ` ${unit}`;
  const parts = item.values.map((entry) =>
    entry.value === null ? `${entry.label} データなし` : `${entry.label} ${numberFormat.format(entry.value)}${suffix}`,
  );
  return `${item.name}：${parts.join("、")}`;
}
