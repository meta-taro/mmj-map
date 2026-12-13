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
 * @property {string} match 名前に含まれる文字列。**他の地域の線と重ならない長さで書く**
 * @property {string} [key] どの名前で引くか（既定は `name:ja`）。**海外の線は `name:ja` を持たない**ことが多いので、
 *   その土地の言葉の `name` で引く（台北・上海・ソウルで実測・2026-12-01）
 * @property {boolean} [exact] 名前**全体**が一致したときだけ当てる。短い名前のため
 *   （ソウルの「1호선」は「인천 도시철도 1호선」＝仁川の別の線の一部でもある）
 * @property {string} color 事業者が決めた色（`#RRGGBB`）
 * @property {string} [operator] 事業者
 * @property {string} [source] 色の出どころ
 */

const OSAKA_METRO = "https://subway.osakametro.co.jp/css/station.css";
const HANKYU = "https://www.hankyu.co.jp/station/css/style.css";
const KINTETSU = "https://www.kintetsu.co.jp/common/rn/css/under.css";
const NANKAI = "https://www.nankai.co.jp/common/css/style.css";
const TAIPEI_METRO = "https://www.metro.taipei/css/global.css";
const SHANGHAI_METRO =
  "https://web.archive.org/web/20240721091737id_/http://service.shmetro.com/skin/css/rpresult.css";
const LTA = "https://www.lta.gov.sg/content/dam/ltagov/getting_around/image/System%20Map.svg";
const SEOUL_METRO = "http://www.seoulmetro.co.kr/kr/getLineData.do";
const SEOUL_LINE9 = "https://www.metro9.co.kr/css/kor/acego.main.css";

const HANOI_METRO = "https://metrohanoi.vn/line/map";
const MTA_GTFS = "http://web.mta.info/developers/data/nyct/subway/google_transit.zip";

/**
 * ニューヨークの地下鉄（2026-12-11 に MTA が配る時刻表データ `routes.txt` の `route_color` から写した）。
 *
 * **タイルの名前は系統（A・B・1・2）ではなく線路**（`IND Sixth Avenue Line`）。
 * MTA は、系統の色を**マンハッタンで通る線路**で決めている（6 番街線を通る B・D・F・M はオレンジ）。
 * だから線路の名前で引き、**その線路を走る系統がみな同じ色のときだけ**載せる。
 *
 * **載せていないもの**: 色の違う系統が同じ線路を走るもの（クイーンズ・ブルバード線の E・F・M・R、
 * ブライトン線の B・Q、4 番街線の D・N・R、カルバー線の F・G、イースタン・パークウェイ線の 2〜5 など）。
 * PATH は MTA の線ではない。名前は線路名で長く、ほかの都市と重ならないが、**名前全体で当てる**
 * （「IRT 42nd Street Line - IRT Lexington Avenue Line connection」のような連絡線に色を付けないため）。
 *
 * @type {readonly RailLine[]}
 */
const NEW_YORK = (/** @type {[string, string][]} */ ([
  ["IND Eighth Avenue Line", "#0062CF"],
  ["IND Fulton Street Line", "#0062CF"],
  ["IND Sixth Avenue Line", "#EB6800"],
  ["IND 63rd Street Line", "#EB6800"],
  ["BMT Myrtle Avenue Line", "#EB6800"],
  ["IND Concourse Line", "#EB6800"],
  ["BMT West End Line", "#EB6800"],
  ["IND Crosstown Line", "#799534"],
  ["BMT Nassau Street Line", "#8E5C33"],
  ["BMT Jamaica Line", "#8E5C33"],
  ["BMT Canarsie Line", "#7C858C"],
  ["IRT 42nd Street Line", "#7C858C"],
  ["BMT Franklin Avenue Line", "#7C858C"],
  ["BMT Broadway Line", "#F6BC26"],
  ["BMT Astoria Line", "#F6BC26"],
  ["BMT 63rd Street Line", "#F6BC26"],
  ["IND Second Avenue Line", "#F6BC26"],
  ["IRT Broadway–Seventh Avenue Line", "#D82233"],
  ["IRT Lenox Avenue Line", "#D82233"],
  ["IRT Lexington Avenue Line", "#009952"],
  ["IRT Jerome Avenue Line", "#009952"],
  ["IRT Pelham Line", "#009952"],
  ["IRT Flushing Line", "#9A38A1"],
  ["IRT Flushing Line (extension)", "#9A38A1"],
])).map(([match, color]) => ({ match, color, key: "name", exact: true, operator: "MTA New York City Transit", source: MTA_GTFS }));

/**
 * 海外の路線色（2026-12-01 に事業者・交通当局のサイトから写した）。
 * **海外の線は `name:ja` をほとんど持たない**ので、その土地の言葉の `name` で引く。
 *
 * - **台北** — 同じ CSS に値が 2 組ある（経路検索と運行状況）。**経路検索の値**を写した
 *   （線を見分けるための色。運行状況は 4 線で少しずつ違う）
 * - **上海** — 事業者のサイトがこちらから繋がらず、**同じ CSS の保存版**（Internet Archive・2024-07）から写した。
 *   2022-01 から中身が変わっていない。15 号線は 4 か所のうち 3 か所の値（1 か所は 14 号線の色の写し間違い）
 * - **シンガポール** — 陸上交通庁（LTA）の路線図 SVG の色
 * - **ソウル** — ソウル交通公社の路線図が読むデータ。**9 号線だけは、その線の事業者（ソウル市メトロ 9 号線）の色**
 * - **ハノイ** — 事業者（ハノイ・メトロ）の路線図の頁が、線ごとに付けている色（2026-12-13）。
 *   頁の上の固定値ではなく、**線のデータから入る値**（`--line-color`）。3 号線は頁では「3.1」（いま走っている区間）
 *
 * **載せていないもの**: 桃園空港 MRT・ホーチミン 1 号線（事業者の値が見つからない）、
 * 牛耳新設線・新林線（その線の事業者のサイトが応答しない）、上海の 3/4 号線の共用区間（2 線の色のどちらとも言えない）。
 *
 * **ソウルの「N호선」は名前全体で当てる。**仁川の「인천 도시철도 1호선」も同じタイルにあり、
 * 一部一致ではソウルの色が付いてしまう。
 *
 * @type {readonly RailLine[]}
 */
const OVERSEAS = [
  ...(/** @type {[string, string][]} */ ([
    ["文湖線", "#C48D32"],
    ["淡水信義線", "#E4002C"],
    ["松山新店線", "#008659"],
    ["中和新蘆線", "#F8B616"],
    ["板南線", "#0070BD"],
    ["環狀線", "#FFDA00"],
  ])).map(([match, color]) => ({ match, color, key: "name", operator: "臺北捷運", source: TAIPEI_METRO })),
  ...[
    "#E3002B", "#8CC220", "#FCD600", "#461D84", "#944D9A", "#D40068", "#ED6F00", "#0094D8", "#87CAED",
    "#C6AFD4", "#871C2B", "#007A60", "#E999C0", "#9A982F", "#C8B38E", "#98D1C0", "#BB796F", "#C09453",
  ].map((color, i) => ({ match: `上海地铁${i + 1}号线`, color, key: "name", operator: "上海地铁", source: SHANGHAI_METRO })),
  ...(/** @type {[string, string][]} */ ([
    ["North South Line", "#E1251B"],
    ["East West Line", "#00953B"],
    ["East-West Line", "#00953B"],
    ["North East Line", "#9E28B5"],
    ["Circle Line", "#FF9E18"],
    ["Downtown Line", "#0055B8"],
    ["Thomson–East Coast Line", "#9D5918"],
    ["Thomson-East Coast Line", "#9D5918"],
  ])).map(([match, color]) => ({ match, color, key: "name", operator: "LTA", source: LTA })),
  ...["#052F93", "#10A643", "#DE6D00", "#0099D1", "#A95094", "#D08D1A", "#657931", "#E74E6D"].flatMap((color, i) => [
    { match: `${i + 1}호선`, color, key: "name", exact: true, operator: "서울교통공사", source: SEOUL_METRO },
    { match: `서울 지하철 ${i + 1}호선`, color, key: "name", operator: "서울교통공사", source: SEOUL_METRO },
  ]),
  { match: "9호선", color: "#A86809", key: "name", exact: true, operator: "서울시메트로9호선", source: SEOUL_LINE9 },
  { match: "서울 지하철 9호선", color: "#A86809", key: "name", operator: "서울시메트로9호선", source: SEOUL_LINE9 },
  // **「Đường sắt đô thị 3 Hà Nội」まで当てる。**「3」だけでは、同じタイルの道の名前（「3」）に付く
  { match: "Đường sắt đô thị 2A Hà Nội", color: "#39C388", key: "name", operator: "Hanoi Metro", source: HANOI_METRO },
  { match: "Đường sắt đô thị 3 Hà Nội", color: "#E70808", key: "name", operator: "Hanoi Metro", source: HANOI_METRO },
  ...NEW_YORK,
];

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
  ...OVERSEAS,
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
 * 1 行ぶんの「この線か」の式。名前の一部で当てる（`exact` なら名前全体）。
 * @param {{ match: string, key?: string, exact?: boolean }} line
 * @returns {unknown[]}
 */
function matches(line) {
  const name = ["coalesce", ["get", line.key ?? "name:ja"], ""];
  return line.exact === true ? ["==", name, line.match] : ["in", line.match, name];
}

/**
 * 名前で色を選ぶ式を作る。どれにも当たらなければ `fallback`（スタイルの色）。
 *
 * @param {readonly { match: string, color: string, key?: string, exact?: boolean }[]} lines
 * @param {unknown} fallback 元の `line-color`。式のこともある（配色の差し替えで）
 * @returns {unknown}
 */
export function railColorExpression(lines, fallback) {
  if (lines.length === 0) return fallback;
  return ["case", ...lines.flatMap((line) => [matches(line), line.color]), fallback];
}

/**
 * スタイルの `rail` の色を、路線色へ差し替える。**元のスタイルは書き換えない。**
 *
 * @param {any} style 読み込んだスタイル
 * @param {readonly { match: string, color: string, key?: string, exact?: boolean }[]} [lines]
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
