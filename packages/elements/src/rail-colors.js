/**
 * 鉄道の線を、事業者が決めた路線色で描く。**ここは純粋関数と、写した色の表。**
 *
 * 路線色は**写すもの**であって作るものではない。独自の配色に置き換えると、
 * 駅の案内板と地図の色が食い違い、読む人が乗り違える。
 *
 * ```html
 * <mmj-map tiles="..." style-url="/styles/modern-dark.json" rail-colors></mmj-map>
 * ```
 *
 * **タイルに色は入っていない。**上流（Protomaps）は鉄道に `name` / `ref` / `kind_detail` を
 * 残すが、OSM の `colour` は落としている。`network` / `operator` も無い（大阪で実測・2026-11-30）。
 * だから**名前（`name:ja`）の一部で引く**。
 *
 * **名前で事業者が決まらない線は、表に載せない。**「東海道本線」は東京・名古屋・大阪を通り、
 * 事業者ごとに色が違う。名前だけで当てると、東京の線に大阪の色が付く。
 * 載せなかった線は、スタイルが元から持っている色のまま描く。
 *
 * **スタイルは 6 枚のまま触らない。**読み込んだあとに `rail` の `line-color` を差し替える
 * （`lang.js` がラベルに対してやっているのと同じ）。色は配色に依らず同じ値を使う。
 * 駅の案内板の色は、地図の配色が昼でも夜でも変わらないため。
 */

/**
 * @typedef {object} RailLine
 * @property {string} match `name:ja` に含まれる文字列。**他の地域の線と重ならない長さで書く**
 * @property {string} color 事業者が決めた色（`#RRGGBB`）
 * @property {string} [operator] 事業者
 * @property {string} [source] 色の出どころ
 */

const OSAKA_METRO = "https://subway.osakametro.co.jp/css/station.css";
const HANKYU = "https://www.hankyu.co.jp/station/css/style.css";
const KINTETSU = "https://www.kintetsu.co.jp/common/rn/css/under.css";
const NANKAI = "https://www.nankai.co.jp/common/css/style.css";

/**
 * 写した路線色（大阪・2026-11-30 に事業者のサイトから写した）。
 * **上から順に当てる。**先に書いたものが後の名前を含んでいると、後のものに届かない（試験で見ている）。
 *
 * **載せていないもの**と、その理由:
 *
 * - **JR 西日本** — 路線記号の色は駅ナンバリングの PDF にしか無く、値を読み取れていない。
 *   百科事典の値は 1 路線に 2 つずつあって、どちらが正か決められない。確かでない色より灰色を選んだ
 * - **京阪・阪神** — 路線ごとの色を出していない（会社の色だけ）
 * - **新幹線** — 路線色が無い
 *
 * 阪急は同じサイトの中に値が 2 組ある（駅の頁と部品の CSS）。**駅の頁の値**を写した。
 * 近鉄は CSS の記号（`opt-line-a` など）を駅ナンバリングの記号で路線に当てた。
 *
 * @type {readonly RailLine[]}
 */
export const RAIL_LINES = Object.freeze([
  { match: "Osaka Metro御堂筋線", color: "#DB260A", operator: "Osaka Metro", source: OSAKA_METRO },
  { match: "Osaka Metro谷町線", color: "#AA1B86", operator: "Osaka Metro", source: OSAKA_METRO },
  { match: "Osaka Metro四つ橋線", color: "#0073BD", operator: "Osaka Metro", source: OSAKA_METRO },
  { match: "Osaka Metro中央線", color: "#00A53C", operator: "Osaka Metro", source: OSAKA_METRO },
  { match: "Osaka Metro千日前線", color: "#EB74A8", operator: "Osaka Metro", source: OSAKA_METRO },
  { match: "Osaka Metro堺筋線", color: "#B24321", operator: "Osaka Metro", source: OSAKA_METRO },
  { match: "Osaka Metro長堀鶴見緑地線", color: "#BBD300", operator: "Osaka Metro", source: OSAKA_METRO },
  { match: "Osaka Metro今里筋線", color: "#F49F00", operator: "Osaka Metro", source: OSAKA_METRO },
  { match: "南港ポートタウン線", color: "#00A6E2", operator: "Osaka Metro", source: OSAKA_METRO },
  { match: "阪急電鉄神戸線", color: "#006FBC", operator: "阪急電鉄", source: HANKYU },
  { match: "阪急電鉄宝塚線", color: "#EC6800", operator: "阪急電鉄", source: HANKYU },
  { match: "阪急電鉄京都線", color: "#03AF7A", operator: "阪急電鉄", source: HANKYU },
  { match: "阪急電鉄千里線", color: "#03AF7A", operator: "阪急電鉄", source: HANKYU },
  { match: "近畿日本鉄道難波線", color: "#C22047", operator: "近畿日本鉄道", source: KINTETSU },
  { match: "近畿日本鉄道奈良線", color: "#C22047", operator: "近畿日本鉄道", source: KINTETSU },
  { match: "近畿日本鉄道生駒線", color: "#C22047", operator: "近畿日本鉄道", source: KINTETSU },
  { match: "近畿日本鉄道大阪線", color: "#2E89D9", operator: "近畿日本鉄道", source: KINTETSU },
  { match: "近畿日本鉄道信貴線", color: "#2E89D9", operator: "近畿日本鉄道", source: KINTETSU },
  { match: "近畿日本鉄道南大阪線", color: "#008446", operator: "近畿日本鉄道", source: KINTETSU },
  { match: "南海電気鉄道南海本線", color: "#0077CE", operator: "南海電気鉄道", source: NANKAI },
  { match: "南海電気鉄道高野線", color: "#04873E", operator: "南海電気鉄道", source: NANKAI },
  { match: "南海電気鉄道汐見橋線", color: "#04873E", operator: "南海電気鉄道", source: NANKAI },
]);

/**
 * 属性があれば入れる。**既定では入れない。**入れると、すべての地図の見え方が変わるため。
 * @param {string | null | undefined} value `getAttribute("rail-colors")`
 * @returns {boolean}
 */
export function readRailColors(value) {
  return value !== null && value !== undefined;
}

/**
 * 名前の一部で色を選ぶ式を作る。どれにも当たらなければ `fallback`（スタイルの色）。
 *
 * @param {readonly { match: string, color: string }[]} lines
 * @param {unknown} fallback 元の `line-color`。式のこともある（配色の差し替えで）
 * @returns {unknown}
 */
export function railColorExpression(lines, fallback) {
  if (lines.length === 0) return fallback;
  const name = ["coalesce", ["get", "name:ja"], ""];
  return ["case", ...lines.flatMap((line) => [["in", line.match, name], line.color]), fallback];
}

/**
 * スタイルの `rail` の色を、路線色へ差し替える。**元のスタイルは書き換えない。**
 *
 * @param {any} style 読み込んだスタイル
 * @param {readonly { match: string, color: string }[]} [lines]
 * @returns {{ style: any, applied: number }} `applied` は差し替えたレイヤの数
 */
export function applyRailColors(style, lines = RAIL_LINES) {
  let applied = 0;
  /** @type {any[]} */
  const layers = [];
  for (const layer of style?.layers ?? []) {
    if (layer?.id !== "rail") {
      layers.push(layer);
      continue;
    }
    applied += 1;
    const color = railColorExpression(lines, layer.paint?.["line-color"]);
    layers.push({ ...layer, paint: { ...layer.paint, "line-color": color } });
  }
  return { style: { ...style, layers }, applied };
}
