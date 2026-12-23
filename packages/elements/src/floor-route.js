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
 *     { "version": 1, "weight": "euclidean", "viewBox": [0, 0, 1200, 800],
 *       "image":  { "light": "plan.svg", "dark": "plan-dark.svg" },   ← 土台の図（網の置き場所から見た場所）
 *       "points": [{ "id", "name", "kind", "facility"?, "x", "y", "lng"?, "lat"? }],
 *       "ways":   [{ "from", "to", "kind", "say"?, "badge"?: { "x", "y" } }],   ← badge は番号の置き場所
 *       "routes": [...] }   ← zumen が先に選んだ答え。ここでは読まない（試験の答え合わせ用）
 *
 * `kind` は点が entrance / shop / elevator / stairs / escalator / turn、
 * 道が walk / stairs / escalator / elevator。**道は向きのある 1 本ずつ**（上りのエスカレーターを下らない）。
 */

/** 読める網の版。**知らない版は読まない**（欄の意味が変わっていたら、違う道を黙って引くより止まる） */
const VERSION = 1;

/** 段差なしを選んだときに通らない道 */
const STEPS = new Set(["stairs", "escalator"]);

/** 道の長さの物差し。両端の点の、図の上の直線距離 */
const WEIGHT = "euclidean";

/**
 * @typedef {{ id: string, name: string, kind: string, facility: string, x: number, y: number, lng: number | null, lat: number | null }} FloorPoint
 * @typedef {{ from: string, to: string, kind: string, say: string, badge: { x: number, y: number } | null }} FloorWay
 * @typedef {{ light: string, dark: string }} FloorImage
 * @typedef {{ viewBox: [number, number, number, number], image: FloorImage | null, points: FloorPoint[], ways: FloorWay[] }} Floor
 */

/**
 * 手順。`way` はその手順が始まる道（点の id の組）で、道ごとに施設が渡す情報（向きなど）を引く鍵になる。
 *
 * @typedef {{ number: number, text: string, arrive: string, x: number, y: number, way: { from: string, to: string } }} FloorStep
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

  // 長さの物差しは直線距離だけ。**違う物差し（所要時間など）で書かれた網を直線で測ると、別の道を選ぶ**
  if (source["weight"] !== undefined && source["weight"] !== WEIGHT) return null;

  const points = readPoints(source["points"]);
  const known = new Set(points.map((point) => point.id));
  const ways = readWays(source["ways"]).filter((way) => known.has(way.from) && known.has(way.to));
  return { viewBox: /** @type {[number, number, number, number]} */ ([...box]), image: readImage(source["image"]), points, ways };
}

/**
 * 土台の図のファイル名。**片方しか無ければ、両方に同じ図を使う**（暗い版が無くても図は出す）。
 *
 * @param {unknown} value
 * @returns {FloorImage | null}
 */
function readImage(value) {
  if (typeof value !== "object" || value === null) return null;
  const light = textOf(/** @type {Record<string, unknown>} */ (value)["light"]);
  const dark = textOf(/** @type {Record<string, unknown>} */ (value)["dark"]);
  if (light === "" && dark === "") return null;
  return { light: light || dark, dark: dark || light };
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
    const { id, name, kind, facility, x, y, lng, lat } = /** @type {Record<string, unknown>} */ (item);
    if (typeof id !== "string" || id === "" || seen.has(id) || !isNumber(x) || !isNumber(y)) continue;
    seen.add(id);
    points.push({
      id,
      name: textOf(name),
      kind: textOf(kind),
      facility: textOf(facility),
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
    const { from, to, kind, say, badge } = /** @type {Record<string, unknown>} */ (item);
    if (typeof from !== "string" || typeof to !== "string") return [];
    return [{ from, to, kind: textOf(kind) || "walk", say: textOf(say), badge: readSpot(badge) }];
  });
}

/**
 * 番号の置き場所（図の単位）。壊れていれば null（道の始まりの点に置く）。
 *
 * @param {unknown} value
 * @returns {{ x: number, y: number } | null}
 */
function readSpot(value) {
  if (typeof value !== "object" || value === null) return null;
  const { x, y } = /** @type {Record<string, unknown>} */ (value);
  return isNumber(x) && isNumber(y) ? { x: /** @type {number} */ (x), y: /** @type {number} */ (y) } : null;
}

/** 行き先にこれを渡すと、**いちばん近い非常口（`kind: "exit"`）**へ向かう */
export const NEAREST_EXIT = "@exit";

/**
 * 入口からお店までの道を選ぶ。**図の上の長さがいちばん短い道**（ダイクストラ）。
 * 道は向きのとおりにしかたどらない。着けなければ null。
 *
 * 行き先が `NEAREST_EXIT` なら、非常口のうち、いちばん近いものまでの道を選ぶ。
 *
 * @param {Floor} floor
 * @param {string} from
 * @param {string} to 点の `id`、または `NEAREST_EXIT`
 * @param {{ stepFree?: boolean }} [options] `stepFree` で階段とエスカレーターを通らない
 * @returns {FloorPoint[] | null}
 */
export function findFloorPath(floor, from, to, options = {}) {
  const byId = new Map(floor.points.map((point) => [point.id, point]));
  const goals = new Set(
    to === NEAREST_EXIT ? floor.points.filter((point) => point.kind === "exit").map((point) => point.id) : byId.has(to) ? [to] : [],
  );
  if (!byId.has(from) || goals.size === 0) return null;

  const outgoing = waysFrom(usableWays(floor, options));
  /** @type {Map<string, number>} */
  const distance = new Map([[from, 0]]);
  /** @type {Map<string, string>} */
  const previous = new Map();
  const done = new Set();
  const queue = new MinQueue();
  queue.push(from, 0);
  /** @type {string | undefined} */
  let reached;

  // 大きな駅の網は点が 1 万を超える。毎回すべての点からいちばん近いものを探すと、それだけで 10 秒かかった
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    const { id: current, length: best } = next;
    if (done.has(current)) continue;
    // 近い順に取り出すので、最初に着いた行き先がいちばん近い（非常口がいくつあっても）
    if (goals.has(current)) {
      reached = current;
      break;
    }
    done.add(current);
    for (const way of outgoing.get(current) ?? []) {
      const length = best + lengthOf(byId.get(way.from), byId.get(way.to));
      if (length < (distance.get(way.to) ?? Infinity)) {
        distance.set(way.to, length);
        previous.set(way.to, current);
        queue.push(way.to, length);
      }
    }
  }

  if (reached === undefined) return null;
  /** @type {FloorPoint[]} */
  const path = [];
  for (let id = /** @type {string | undefined} */ (reached); id !== undefined; id = id === from ? undefined : previous.get(id)) {
    path.unshift(/** @type {FloorPoint} */ (byId.get(id)));
  }
  return path;
}

/**
 * 通ってよい道。**段差なしなら、階段とエスカレーターを除く**（道を選ぶときと、手順の文を拾うときで同じものを使う）。
 *
 * @param {Floor} floor
 * @param {{ stepFree?: boolean }} options
 */
function usableWays(floor, options) {
  return floor.ways.filter((way) => !(options.stepFree && STEPS.has(way.kind)));
}

/**
 * 点ごとに、そこから出る道を引けるようにする。
 *
 * @param {FloorWay[]} ways
 * @returns {Map<string, FloorWay[]>}
 */
function waysFrom(ways) {
  /** @type {Map<string, FloorWay[]>} */
  const outgoing = new Map();
  for (const way of ways) {
    const list = outgoing.get(way.from);
    if (list) list.push(way);
    else outgoing.set(way.from, [way]);
  }
  return outgoing;
}

/**
 * いちばん短いものから取り出す列（二分ヒープ）。同じ点が古い長さで残っても、取り出した側で読み捨てる。
 */
class MinQueue {
  /** @type {{ id: string, length: number }[]} */
  #items = [];

  /**
   * @param {string} id
   * @param {number} length
   */
  push(id, length) {
    this.#items.push({ id, length });
    let at = this.#items.length - 1;
    while (at > 0) {
      const parent = (at - 1) >> 1;
      if (this.#length(parent) <= this.#length(at)) break;
      this.#swap(parent, at);
      at = parent;
    }
  }

  /** @returns {{ id: string, length: number } | undefined} */
  pop() {
    const items = this.#items;
    const top = items[0];
    const last = items.pop();
    if (top === undefined || last === undefined || items.length === 0) return top;
    items[0] = last;
    for (let at = 0; ; ) {
      const left = at * 2 + 1;
      const right = left + 1;
      let smallest = at;
      if (this.#length(left) < this.#length(smallest)) smallest = left;
      if (this.#length(right) < this.#length(smallest)) smallest = right;
      if (smallest === at) break;
      this.#swap(smallest, at);
      at = smallest;
    }
    return top;
  }

  /**
   * 列の外は、どれより長いものとして扱う（子の無い所で比べても動かない）。
   *
   * @param {number} at
   */
  #length(at) {
    return this.#items[at]?.length ?? Infinity;
  }

  /**
   * @param {number} a
   * @param {number} b
   */
  #swap(a, b) {
    const items = this.#items;
    const first = items[a];
    const second = items[b];
    if (first === undefined || second === undefined) return;
    items[a] = second;
    items[b] = first;
  }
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
 * 同じ 2 点を階段とエレベーターの両方が結ぶ施設もあるので、**道を選んだときと同じ `stepFree` を渡す。**
 *
 * **上下の道（階段・エスカレーター・エレベーター）の手順には、着く所の名前を `arrive` に添える。**
 * 同じ道が、途中の階で降りる経路にも通り過ぎる経路にも使われるので、文（`say`）には降りる階を書けない。
 * そこで、同じ種類の上下の道が続いた最後の点の名前を使う（次の手順の始まりで区切る）。
 * 着く所が行き先そのものなら添えない（行き先の名前は見出しに出ている）。
 *
 * @param {Floor} floor
 * @param {FloorPoint[]} path
 * @param {{ stepFree?: boolean }} [options]
 * @returns {FloorStep[]}
 */
export function floorSteps(floor, path, options = {}) {
  const outgoing = waysFrom(usableWays(floor, options));
  const legs = path.slice(1).map((end, at) => outgoing.get(path[at]?.id ?? "")?.find((candidate) => candidate.to === end.id));
  /** @type {FloorStep[]} */
  const steps = [];
  for (const [at, way] of legs.entries()) {
    const start = path[at];
    if (!way || !start || way.say === "") continue;
    // 番号の置き場所は、施設の側（図を描いた側）が決めたものを優先する。図の込み具合は描いた側にしか分からない
    const spot = way.badge ?? start;
    steps.push({
      number: steps.length + 1,
      text: way.say,
      arrive: arrivalOf(path, legs, at),
      x: spot.x,
      y: spot.y,
      way: { from: way.from, to: way.to },
    });
  }
  return steps;
}

const VERTICAL = new Set(["stairs", "escalator", "elevator"]);

/**
 * 上下の道 `legs[at]` から、同じ種類の上下の道が続いた先の点の名前。上下の道でなければ ""。
 *
 * @param {FloorPoint[]} path
 * @param {(FloorWay | undefined)[]} legs
 * @param {number} at
 */
function arrivalOf(path, legs, at) {
  const kind = legs[at]?.kind ?? "";
  if (!VERTICAL.has(kind)) return "";
  let last = at;
  for (let next = at + 1; next < legs.length; next++) {
    const leg = legs[next];
    if (!leg || leg.kind !== kind || leg.say !== "") break;
    last = next;
  }
  const point = path[last + 1];
  return point && last + 1 < path.length - 1 ? point.name : "";
}
