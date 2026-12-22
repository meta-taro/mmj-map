/**
 * 施設の中の道順を、立体の図（zumen が描く）の上で選ぶ。**DOM に触らない純粋関数だけ。**
 *
 * ## 分け方
 * - **土台の図と道の網は zumen が描く。**図は SVG（明暗 2 枚・同じ形）、網は JSON。
 *   網の座標は**図の viewBox の単位そのもの**（立体の投影は zumen 側で済ませてある）
 * - **道を選んで線を引くのは MMJ。**お店がいくつあっても、図と網は施設に 1 つで済む
 *
 * MMJ は館内のデータを持たない（地図と同じく、見せ方だけを持つ）。網を渡すのは導入する側。
 *
 * ## 網の形（version 1）
 *
 *     { "version": 1, "viewBox": [0, 0, 1200, 800],
 *       "points": [{ "id", "name", "kind", "x", "y", "lng"?, "lat"? }],
 *       "ways":   [{ "from", "to", "kind", "say"? }],
 *       "routes": [...] }   ← zumen が先に選んだ答え。ここでは読まない（試験の答え合わせ用）
 *
 * `kind` は点が entrance / shop / elevator / stairs / escalator / turn、
 * 道が walk / stairs / escalator / elevator。**道は向きのある 1 本ずつ**（上りのエスカレーターを下らない）。
 */

/** 読める網の版。**知らない版は読まない**（欄の意味が変わっていたら、違う道を黙って引くより止まる） */
const VERSION = 1;

/** 段差なしを選んだときに通らない道 */
const STEPS = new Set(["stairs", "escalator"]);

/**
 * @typedef {{ id: string, name: string, kind: string, x: number, y: number, lng: number | null, lat: number | null }} FloorPoint
 * @typedef {{ from: string, to: string, kind: string, say: string }} FloorWay
 * @typedef {{ viewBox: [number, number, number, number], points: FloorPoint[], ways: FloorWay[] }} Floor
 * @typedef {{ number: number, text: string, x: number, y: number }} FloorStep
 */

/** @param {unknown} value */
const isNumber = (value) => typeof value === "number" && Number.isFinite(value);

/** @param {unknown} value */
const textOf = (value) => (typeof value === "string" ? value : "");

/**
 * zumen の網を読む。**読めないもの（版違い・viewBox 無し）は null。**
 * 壊れた点と、無い点を指す道は捨てて、残りを読む（1 か所の書き間違いで全部を捨てない）。
 *
 * @param {unknown} json
 * @returns {Floor | null}
 */
export function readFloor(json) {
  if (typeof json !== "object" || json === null) return null;
  const source = /** @type {Record<string, unknown>} */ (json);
  if (source["version"] !== VERSION) return null;

  const box = source["viewBox"];
  if (!Array.isArray(box) || box.length !== 4 || !box.every(isNumber) || box[2] <= 0 || box[3] <= 0) return null;

  const points = readPoints(source["points"]);
  const known = new Set(points.map((point) => point.id));
  const ways = readWays(source["ways"]).filter((way) => known.has(way.from) && known.has(way.to));
  return { viewBox: /** @type {[number, number, number, number]} */ ([...box]), points, ways };
}

/**
 * @param {unknown} value
 * @returns {FloorPoint[]}
 */
function readPoints(value) {
  if (!Array.isArray(value)) return [];
  /** @type {FloorPoint[]} */
  const points = [];
  const seen = new Set();
  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    const { id, name, kind, x, y, lng, lat } = /** @type {Record<string, unknown>} */ (item);
    if (typeof id !== "string" || id === "" || seen.has(id) || !isNumber(x) || !isNumber(y)) continue;
    seen.add(id);
    points.push({
      id,
      name: textOf(name),
      kind: textOf(kind),
      x: /** @type {number} */ (x),
      y: /** @type {number} */ (y),
      lng: isNumber(lng) ? /** @type {number} */ (lng) : null,
      lat: isNumber(lat) ? /** @type {number} */ (lat) : null,
    });
  }
  return points;
}

/**
 * @param {unknown} value
 * @returns {FloorWay[]}
 */
function readWays(value) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (typeof item !== "object" || item === null) return [];
    const { from, to, kind, say } = /** @type {Record<string, unknown>} */ (item);
    if (typeof from !== "string" || typeof to !== "string") return [];
    return [{ from, to, kind: textOf(kind) || "walk", say: textOf(say) }];
  });
}

/**
 * 入口からお店までの道を選ぶ。**図の上の長さがいちばん短い道**（ダイクストラ）。
 * 道は向きのとおりにしかたどらない。着けなければ null。
 *
 * @param {Floor} floor
 * @param {string} from
 * @param {string} to
 * @param {{ stepFree?: boolean }} [options] `stepFree` で階段とエスカレーターを通らない
 * @returns {FloorPoint[] | null}
 */
export function findFloorPath(floor, from, to, options = {}) {
  const byId = new Map(floor.points.map((point) => [point.id, point]));
  if (!byId.has(from) || !byId.has(to)) return null;

  const usable = floor.ways.filter((way) => !(options.stepFree && STEPS.has(way.kind)));
  /** @type {Map<string, number>} */
  const distance = new Map([[from, 0]]);
  /** @type {Map<string, string>} */
  const previous = new Map();
  const done = new Set();

  // 点は多くて数百。並べ替えの列を持たず、毎回いちばん近い点を探す
  for (;;) {
    let current = null;
    let best = Infinity;
    for (const [id, length] of distance) {
      if (!done.has(id) && length < best) [current, best] = [id, length];
    }
    if (current === null || current === to) break;
    done.add(current);
    for (const way of usable) {
      if (way.from !== current) continue;
      const length = best + lengthOf(byId.get(way.from), byId.get(way.to));
      if (length < (distance.get(way.to) ?? Infinity)) {
        distance.set(way.to, length);
        previous.set(way.to, current);
      }
    }
  }

  if (!distance.has(to)) return null;
  /** @type {FloorPoint[]} */
  const path = [];
  for (let id = /** @type {string | undefined} */ (to); id !== undefined; id = id === from ? undefined : previous.get(id)) {
    path.unshift(/** @type {FloorPoint} */ (byId.get(id)));
  }
  return path;
}

/**
 * @param {FloorPoint | undefined} a
 * @param {FloorPoint | undefined} b
 */
function lengthOf(a, b) {
  return a && b ? Math.hypot(b.x - a.x, b.y - a.y) : Infinity;
}

/**
 * 道順の手順。**`say` の付いた道の始まりの点に、1 から順に番号を振る。**
 * 番号の札を置く場所と、並べる文が同じ順になる（図の ①② と文の 1. 2. が食い違わない）。
 *
 * @param {Floor} floor
 * @param {FloorPoint[]} path
 * @returns {FloorStep[]}
 */
export function floorSteps(floor, path) {
  /** @type {FloorStep[]} */
  const steps = [];
  for (const [at, start] of path.entries()) {
    const end = path[at + 1];
    if (end === undefined) break;
    const way = floor.ways.find((candidate) => candidate.from === start.id && candidate.to === end.id);
    if (!way || way.say === "") continue;
    steps.push({ number: steps.length + 1, text: way.say, x: start.x, y: start.y });
  }
  return steps;
}
