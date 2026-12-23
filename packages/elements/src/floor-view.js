/**
 * `<mmj-floor>` の見せ方の決めごと。**DOM に触らない純粋関数だけ。**
 *
 * 道を選ぶのは `floor-route.js`、ここは選んだ道をどう見せるか（線・矢印・選択肢・広げ方）。
 */

import { NEAREST_EXIT } from "./floor-route.js";

/** 広げられる上限（元の大きさの何倍まで）。施設の図は、6 倍で売り場の字まで読める */
export const MAX_SCALE = 6;

/** 矢印を置く区間の長さの下限（矢印の大きさの何倍か）。曲がり角の細かい点ごとに矢印を詰めない */
const ARROW_GAP = 3;

/**
 * @typedef {import("./floor-route.js").Floor} Floor
 * @typedef {import("./floor-route.js").FloorPoint} FloorPoint
 * @typedef {{ x: number, y: number }} XY
 * @typedef {{ scale: number, x: number, y: number }} View 図の映し方（左上をどれだけずらし、何倍にするか）
 * @typedef {{ width: number, height: number }} Box
 */

/**
 * 出発と行き先の選択肢。**出発は入口、行き先はお店（お手洗を含む）。**
 * 網に非常口（`kind: "exit"`）があれば、行き先の先頭に「近い非常口」を置き、出発にお店も並べる。
 * 曲がり角・エレベーター・階段は通り道で、選ぶ先ではない。並びは網に書かれた順（施設が決めた順）。
 *
 * @param {Floor} floor
 * @returns {{ starts: FloorPoint[], goals: FloorPoint[] }}
 */
export function floorChoices(floor) {
  const entrances = floor.points.filter((point) => point.kind === "entrance");
  const shops = floor.points.filter((point) => point.kind === "shop");
  const exit = floor.points.find((point) => point.kind === "exit");
  if (!exit) return { starts: entrances, goals: shops };
  // 非常のときは、館内の居場所（お店）から逃げる。行き先の先頭に「近い非常口」を置く
  /** @type {FloorPoint} */
  const nearest = { ...exit, id: NEAREST_EXIT, name: "近い非常口", facility: "" };
  return { starts: [...entrances, ...shops], goals: [nearest, ...shops] };
}

/**
 * 非常口への道を出すあいだ、必ず添える文。
 * **MMJ は、火や煙で通れなくなった道を知らない。**施設の放送と係員の案内が先に立つ。
 */
export const EXIT_NOTICE = "非常のときは、施設の放送と係員の指示に従ってください。";

/**
 * 探す欄を出す選択肢の数。**これより多いときだけ出す**（少なければ箱を開けば全部見える）。
 * 大きな駅は出口・改札・店で数百になり、箱を開いて目で探すのは無理になる。
 */
export const SEARCH_FROM = 12;

/**
 * 探すための形にそろえる。全角と半角（NFKC）・大文字と小文字・カタカナとひらがなを区別せず、空白を捨てる。
 *
 * @param {string} text
 */
function searchable(text) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ァ-ヶ]/gu, (letter) => String.fromCodePoint(/** @type {number} */ (letter.codePointAt(0)) - 0x60))
    .replace(/\s/gu, "");
}

/**
 * 箱に並べる選択肢。**名前の一部で絞る。**名前の無い点は id で見せ、id で探す。
 *
 * いま選んでいるものが絞った中に無ければ、先頭に件数の行（`heading`）を置く。
 * そうしないと、絞って 1 件だけ残ったとき、箱がそれを選んだ形で出て、**選び直しても「変わった」にならない。**
 *
 * @param {readonly FloorPoint[]} points
 * @param {string} query
 * @param {string} chosen
 * @returns {{ heading: string | null, options: { value: string, label: string }[] }}
 */
export function choiceList(points, query, chosen) {
  const wanted = searchable(query);
  const options = points
    .map((point) => ({ value: point.id, label: point.name || point.id }))
    .filter((option) => searchable(option.label).includes(wanted));
  if (options.length === 0) return { heading: "見つかりません", options };
  const heading = options.some((option) => option.value === chosen) ? null : `${options.length} 件`;
  return { heading, options };
}

/** @param {number} value */
const round = (value) => Math.round(value * 10) / 10;

/**
 * 線の座標（SVG の `points`）。図の単位なので、小数は 1 桁で足りる。
 *
 * @param {readonly XY[]} path
 */
export function routeLine(path) {
  return path.map((point) => `${round(point.x)},${round(point.y)}`).join(" ");
}

/**
 * 進む向きの矢印。**区間の真ん中に、進む向きの角度（度・右が 0・下向きが 90）で置く。**
 * 矢印の大きさの {@link ARROW_GAP} 倍より短い区間には置かない。
 *
 * @param {readonly XY[]} path
 * @param {number} size 矢印の大きさ（図の単位）
 * @returns {{ x: number, y: number, angle: number }[]}
 */
export function routeArrows(path, size) {
  return path.flatMap((start, at) => {
    const end = path[at + 1];
    if (end === undefined || Math.hypot(end.x - start.x, end.y - start.y) < size * ARROW_GAP) return [];
    const angle = (Math.atan2(end.y - start.y, end.x - start.x) * 180) / Math.PI;
    return [{ x: round((start.x + end.x) / 2), y: round((start.y + end.y) / 2), angle: round(angle) }];
  });
}

/**
 * 土台の図の URL。**網に書かれた名前は、網の置き場所から見た相対**として解く。
 * 網に名前が無ければ null（置く側が `image` 属性で渡す）。
 *
 * @param {Floor} floor
 * @param {string} source 網の URL（解いたもの）
 * @param {boolean} dark 暗い版を使うか
 * @returns {string | null}
 */
export function floorImageUrl(floor, source, dark) {
  if (!floor.image) return null;
  try {
    return new URL(dark ? floor.image.dark : floor.image.light, source).href;
  } catch {
    // 網の URL が解けない（about:blank など）ときは、図を出せない。置く側が属性で渡せばよい
    return null;
  }
}

/**
 * どこからどこまでの道順か。図の読み上げ（`aria-label`）と見出しに同じ文を使う。
 *
 * @param {string} from
 * @param {string} to
 * @param {boolean} stepFree
 */
export function routeTitle(from, to, stepFree) {
  return `${from}から${to}までの道順${stepFree ? "（段差なし）" : ""}`;
}

/**
 * @param {number} value
 * @param {number} low
 * @param {number} high
 */
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/**
 * **図の端より外へ出さない。**広げた図が枠を覆っているあいだだけ動ける。
 *
 * @param {View} view
 * @param {Box} box
 * @returns {View}
 */
function keepInside(view, box) {
  return {
    scale: view.scale,
    // `-0` を残さない（比べたときに 0 と食い違って見える）
    x: clamp(view.x, box.width * (1 - view.scale), 0) || 0,
    y: clamp(view.y, box.height * (1 - view.scale), 0) || 0,
  };
}

/**
 * 図を広げる・縮める。**押した点（枠の中の座標）を動かさない。**
 * 元の大きさより小さくはせず、{@link MAX_SCALE} 倍で止める。
 *
 * @param {View} view
 * @param {number} factor 今の何倍にするか
 * @param {XY} at 枠の左上からの位置（px）
 * @param {Box} box 枠の大きさ（px）
 * @returns {View}
 */
export function zoomAt(view, factor, at, box) {
  const scale = clamp(view.scale * factor, 1, MAX_SCALE);
  const ratio = scale / view.scale;
  return keepInside({ scale, x: at.x - (at.x - view.x) * ratio, y: at.y - (at.y - view.y) * ratio }, box);
}

/**
 * 図を動かす（指・マウスで引いた分）。
 *
 * @param {View} view
 * @param {number} dx
 * @param {number} dy
 * @param {Box} box
 * @returns {View}
 */
export function panBy(view, dx, dy, box) {
  return keepInside({ scale: view.scale, x: view.x + dx, y: view.y + dy }, box);
}

/** 狭い枠で、はじめに道へ寄せるときの倍率の上限。**これ以上は、どの階のどこかが分からなくなる** */
export const FIT_SCALE = 2.5;

/** 道のまわりに残す余白（枠の何割を道に使うか） */
const FIT_FILL = 0.7;

/**
 * 道が枠に収まるように寄せた映し方。**道の真ん中を枠の真ん中へ置き、{@link FIT_SCALE} 倍までで止める。**
 * 狭い枠（携帯）では、元の大きさだと施設全体が小さく、道が点のように見えるため。
 *
 * @param {readonly XY[]} path
 * @param {Box} box 枠の大きさ（px）
 * @param {[number, number, number, number]} viewBox
 * @returns {View}
 */
export function fitRoute(path, box, viewBox) {
  if (path.length === 0) return { scale: 1, x: 0, y: 0 };
  const [left, top, width] = viewBox;
  const unit = box.width / width;
  const xs = path.map((point) => (point.x - left) * unit);
  const ys = path.map((point) => (point.y - top) * unit);
  const spanX = Math.max(...xs) - Math.min(...xs);
  const spanY = Math.max(...ys) - Math.min(...ys);
  const scale = clamp(Math.min(FIT_SCALE, (box.width * FIT_FILL) / spanX, (box.height * FIT_FILL) / spanY), 1, FIT_SCALE);
  const middleX = (Math.max(...xs) + Math.min(...xs)) / 2;
  const middleY = (Math.max(...ys) + Math.min(...ys)) / 2;
  return keepInside({ scale, x: box.width / 2 - middleX * scale, y: box.height / 2 - middleY * scale }, box);
}

/** 札を置き直すとき、元の場所のまわりで試す向きの数 */
const SPREAD_TURNS = 12;

/** 札を置き直すとき、元の場所から何重まで外へ探すか */
const SPREAD_RINGS = 3;

/**
 * 番号の札を、**どの 2 つも `gap` 以上離れるように**置き直す。座標と `gap` は同じ単位（図の単位）。
 * 縮めた図（携帯で上下に長い道を全部見せるとき）では、図の上で離れた札も画面では重なるため。
 *
 * 先の番号から順に置き、重なる札だけを元の場所のまわりへずらす（重なった相手から離れる向きを先に試す）。
 * 離れている札は動かさない。渡した並びは書き換えず、新しい並びを返す。
 *
 * @template {XY} T
 * @param {readonly T[]} spots
 * @param {number} gap
 * @returns {T[]}
 */
export function spreadBadges(spots, gap) {
  /** @type {T[]} */
  const placed = [];
  for (const spot of spots) placed.push({ ...spot, ...freeSpot(spot, placed, gap) });
  return placed;
}

/**
 * @param {XY} spot
 * @param {readonly XY[]} placed
 * @param {number} gap
 * @returns {XY}
 */
function freeSpot(spot, placed, gap) {
  const clash = (/** @type {XY} */ at) => placed.find((other) => Math.hypot(at.x - other.x, at.y - other.y) < gap);
  const first = clash(spot);
  if (!first) return { x: spot.x, y: spot.y };
  // 重なった相手から離れる向きを 0 度にする。同じ場所なら真下から
  const away = first.x === spot.x && first.y === spot.y ? Math.PI / 2 : Math.atan2(spot.y - first.y, spot.x - first.x);
  for (let ring = 1; ring <= SPREAD_RINGS; ring++) {
    for (let turn = 0; turn < SPREAD_TURNS; turn++) {
      // 0, +30, -30, +60, -60 … の順に、離れる向きに近いものから試す
      const step = Math.ceil(turn / 2) * (turn % 2 === 0 ? -1 : 1);
      const angle = away + (step * 2 * Math.PI) / SPREAD_TURNS;
      const at = { x: spot.x + Math.cos(angle) * gap * ring, y: spot.y + Math.sin(angle) * gap * ring };
      if (!clash(at)) return at;
    }
  }
  // どこにも空きが無いほど込んでいれば、元の場所に置く（札を消すより、重なっても出すほうがよい）
  return { x: spot.x, y: spot.y };
}
