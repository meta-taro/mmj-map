/**
 * 経路の描き方を組む。**ここは純粋関数**（地図に触るのは `mmj-route.js`）。
 *
 * **経路を計算しない。**計算には道路グラフとルーティングエンジンが要り、
 * それは D-003（地図サーバーを立てない）の外側にある。
 * **作るのは外（API でも AI でも）で、ここは描くだけ。**
 * 「データを持たない。表現を持つ」の形そのもの。
 *
 * 渡す GeoJSON はこの形:
 *
 *   LineString                      → 経路の線
 *   Point + `instruction`           → 曲がる地点の吹き出し（「コンビニを左折」）
 *   Point + `instruction` + `image` → 写真つきの吹き出し
 *
 * **後から足せる。**経路を描いたあとで案内の点だけ増やしても、同じ形で描ける。
 */
import { isSafeImage } from "./popup.js";
import { PIN_PHOTO } from "./pin.js";

/**
 * 渡されなかったときの値。
 *
 * **色は新しく作っていない**（baseline §11）。`color` は MapLibre の Marker が元から
 * 使っている値で、`casingColor` は `styles/modern-dark.json` の `label-*` の縁取りと同じ。
 * **置く側が属性で差し替えられる**し、`<mmj-map accent>` があればそちらが既定になる。
 */
export const ROUTE_DEFAULTS = {
  color: "#3FB1CE",
  casingColor: "#111418",
  width: 6,
  /** 縁取りは本体より何 px 太いか。**細いと縁にならない** */
  casingExtra: 4,
  /** 案内文を読む属性名。媒体ごとに違うので差し替えられる */
  stepKey: "instruction",
};

/** 線だけを描く。**同じ source に入っている点まで線にしない** */
const LINE_ONLY = ["==", ["geometry-type"], "LineString"];

/**
 * ピンの丸の半径（px）。**写真が入るほうを大きくする。**
 *
 * 写真を既定の点（7px）に入れても、**何かが入っているのか汚れなのか分からない**。
 * 12px は「小さくて何が写っているかは分からないが、写真だと分かる」ところ。
 * **実測で決め直すこと**（2026-10-09 に手元と本番で見て決めた値）。
 */
const PIN_RADIUS = { dot: 7, photo: 12 };

/**
 * 丸の下に付ける尖りの高さ（px）。**先端がその地点になる。**
 *
 * **丸だけだと、どこを指しているのか分からない。**地図の目印は
 * 「先端がその地点」という読み方が共通していて、丸を中央に置くと
 * **半径のぶん、指す場所がぼやける**（2026-10-09 の依頼）。
 *
 * **形は 3 回直している。**全部、実物を見ての指摘（同日）。
 *
 * 1. 8px は小さすぎた——「**さんかくがちいさくて視認できません**」
 * 2. 高さ 15px にしたら鋭くなった——「もうすこし緩和してほしい」
 * 3. 底辺を広げて比を 0.85（ほぼ正三角形）にしても変わらなかった——
 *    「**ちょと鋭利すぎてこわいのでかわいらしいピンがいいのです**」
 *
 * **3 で、比を直す路線そのものが誤りだと分かった。**
 * 原因は比ではなく、**丸と三角を別々に置いていたこと**。
 * 継ぎ目があるので「丸に針が刺さっている」ように見え、
 * 三角をどう整えても消えない。
 *
 * **一体の雫形にする。**本体の丸がそのまま下へ流れて先になる形
 * （地図のピンで一般的な形）。角が立たず、先も短い。
 *
 * **寸法と `d` は `pin.js` が持つ。**お店の点（canvas）でも同じ形を使うので、
 * **ここに数字を書き戻さないこと**（片方だけ直すと形が食い違う）。
 */

/**
 * ピンの中に何を出すかを決める。**ここは判断だけ**で、SVG は `mmj-route.js` が組む。
 *
 * ## なぜ要るのか
 *
 * **写真があることは、押す前に分からないといけない。**
 * 2026-10-09 に「**ピンに画像があるとわからないですよ**」と指摘を受けた。
 * 吹き出しを開くまで分からないなら、**写真は無いのと同じ**になる
 * （`3d-route.html` を独立させたときの「押さないと出ない機能は、無いのと同じ」と同型）。
 *
 * **合図のために別の印を足さない。**丸の中が写真になっていれば、
 * **小さくて何が写っているか分からなくても「写真がある」は伝わる**
 * （「ちいさくてみえなくてもよくて、そうするとなんかがぞうあるなってわかる感じ」）。
 * 輪や角マークを足すのは、同じことを二重に言うことになる。
 *
 * **安全でない URL は写真として扱わない。**SVG の `<image href>` は
 * 吹き出しの `<img src>` と同じ経路で危ない URL を踏むので、
 * **`popup.js` と同じ判定**を通す（写すと片方だけ直す事故が起きる）。
 *
 * ## 線の上で溶けないようにする
 *
 * **色だけで描くと、経路の線と同化する。**2026-10-09 に
 * 「みちあんないの線といろがどうかしています。**ボーダーでほそいせんでかこめるといいかも**」
 * と指摘を受けた。線は「色 ＋ 縁取り（casing）」で地図から浮かせているので、
 * **ピンも同じ作りにする**。**新しい色は作らない**（baseline §11）——
 * 線の縁取りと同じ値（`casingColor`）で細く囲う。
 *
 * @param {{ image?: unknown }} step `extractSteps` が返す 1 件
 * @param {string} color 丸と縁の色（`step-color` / `accent` / 既定）
 * @param {string} [casing] 囲いの色。既定は経路の線の縁取りと同じ
 * @returns {{
 *   kind: "photo" | "dot", href: string | null,
 *   radius: number, body: number, tail: number,
 *   width: number, height: number, color: string, casing: string,
 * }}
 */
export function stepPinSpec(step, color, casing = ROUTE_DEFAULTS.casingColor) {
  const image = typeof step?.image === "string" ? step.image.trim() : "";
  const usable = image !== "" && isSafeImage(image);
  // **寸法は `pin.js` から。**写真を出さない点は、いままでの小さい丸のまま
  const size = usable
    ? PIN_PHOTO
    : { radius: PIN_RADIUS.dot, body: PIN_RADIUS.dot, tail: 0, width: PIN_RADIUS.dot * 2, height: PIN_RADIUS.dot * 2 };
  return {
    kind: usable ? "photo" : "dot",
    href: usable ? image : null,
    ...size,
    color,
    casing,
  };
}

/** 矢印の間隔（px）。**詰めすぎると線が模様になり、空けすぎると短い区間に 1 つも乗らない** */
const ARROW_SPACING = 64;

/**
 * 経路の source と layer を組む。
 *
 * - `offset`：線を進む向きの右へずらす幅（px・負で左）。`route-marks.js` の `sideOffset` が決める
 * - `arrowImage`：線の上に並べる矢印の画像の名前。**渡したときだけ**矢印の層を足す
 *   （画像は呼ぶ側が `addImage` する。画素の大きさが画面の密度で変わるため）
 *
 * @param {{ id: string, data: any, color?: string, casingColor?: string, width?: number, offset?: number, arrowImage?: string }} input
 * @returns {{ sourceId: string, source: any, layers: any[] }}
 */
export function buildRouteSpec(input) {
  if (!input.id) {
    // 名前が衝突すると後勝ちで消える。**黙って消えると原因が分からない**
    throw new Error("[mmj-route] id が要ります");
  }
  if (countLines(input.data) === 0) {
    // 空の経路を黙って描かない。「線が出ない」理由をここで言う
    throw new Error("[mmj-route] LineString が 1 本もありません（経路の線が入っていません）");
  }

  const color = input.color ?? ROUTE_DEFAULTS.color;
  const casingColor = input.casingColor ?? ROUTE_DEFAULTS.casingColor;
  const width = input.width ?? ROUTE_DEFAULTS.width;
  const layout = { "line-cap": "round", "line-join": "round" };
  const offset = Number.isFinite(input.offset) ? Number(input.offset) : 0;
  // **ずらさないなら `line-offset` を書かない。**いままでの線と、層の中身まで同じにする
  const shift = offset === 0 ? {} : { "line-offset": offset };

  return {
    sourceId: input.id,
    source: { type: "geojson", data: input.data },
    // **縁取りが先、本体が後。**順が逆だと本体が隠れる
    layers: [
      {
        id: `${input.id}-casing`,
        type: "line",
        source: input.id,
        filter: LINE_ONLY,
        layout,
        paint: { "line-color": casingColor, "line-width": width + ROUTE_DEFAULTS.casingExtra, ...shift },
      },
      {
        id: `${input.id}-line`,
        type: "line",
        source: input.id,
        filter: LINE_ONLY,
        layout,
        paint: { "line-color": color, "line-width": width, ...shift },
      },
      ...(input.arrowImage ? [arrowLayer(input.id, input.arrowImage, offset)] : []),
    ],
  };
}

/**
 * 線の上に矢印を並べる層。**記号の右を線の進む向きへ回す**（`symbol-placement: line`）。
 *
 * - `icon-keep-upright: false`——既定の `true` だと、左へ進む区間で矢印が裏返って**逆を指す**
 * - `icon-allow-overlap` / `icon-ignore-placement`——地名の文字に負けて消えない。
 *   矢印は線の上にしか乗らず、線はもう文字の上に描いている
 * - `icon-offset`——線をずらしたぶん、矢印も同じだけずらす。記号の中の y は**進む向きの右**
 *   なので、`line-offset` と同じ符号で動く
 *
 * @param {string} id @param {string} image @param {number} offset
 */
function arrowLayer(id, image, offset) {
  return {
    id: `${id}-arrows`,
    type: "symbol",
    source: id,
    filter: LINE_ONLY,
    layout: {
      "symbol-placement": "line",
      "symbol-spacing": ARROW_SPACING,
      "icon-image": image,
      "icon-rotation-alignment": "map",
      "icon-keep-upright": false,
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
      "icon-offset": [0, offset],
    },
  };
}

/** @param {any} data */
function features(data) {
  return Array.isArray(data?.features) ? data.features : [];
}

/** @param {any} data */
function countLines(data) {
  return features(data).filter((/** @type {any} */ f) => f?.geometry?.type === "LineString").length;
}

/**
 * 案内文を持つ点を拾う。**壊れたデータでも落ちない**（空を返す）。
 *
 * @param {any} data GeoJSON
 * @param {string} [key] 案内文を読む属性名
 * @returns {{ lngLat: [number, number], text: string, image: string | null }[]}
 */
export function extractSteps(data, key = ROUTE_DEFAULTS.stepKey) {
  /** @type {{ lngLat: [number, number], text: string, image: string | null }[]} */
  const found = [];
  for (const feature of features(data)) {
    if (feature?.geometry?.type !== "Point") continue;
    const text = feature?.properties?.[key];
    if (typeof text !== "string" || text === "") continue;

    const coordinates = feature.geometry.coordinates;
    if (!Array.isArray(coordinates) || coordinates.length < 2) continue;

    const image = feature.properties?.["image"];
    found.push({
      lngLat: /** @type {[number, number]} */ ([Number(coordinates[0]), Number(coordinates[1])]),
      text,
      image: typeof image === "string" && image !== "" ? image : null,
    });
  }
  return found;
}

/**
 * 寄せるときの左右の余白（px）。**名札がはみ出す側に、はみ出すぶんだけ**空ける。
 *
 * 名札は地点の真上に左右へ広がる。0.14.0 は「線の余白 + 長いほうの名札の半分」を**左右の両側に**
 * 空けていて、狭い画面で 1 段ほど引いて見えた（導入先の報告・2026-11-25）。直したのは 2 つ。
 *
 * - **名札が要るのは縁との隙間（`edge`）だけ。**線の余白（`base`）に名札の幅を足さない
 * - **名札が線の内側に収まる側は空けない**
 *
 * 余白を増やすと線の幅が縮み、地点どうしが近づく。**縮んだ幅で測り直す**（数回で落ち着く）。
 * 高さで寄せ方が決まるときは線の幅がもっと狭く、名札の余裕は増えるので、ここで足りる。
 *
 * @param {{
 *   width: number,
 *   base: number,
 *   edge: number,
 *   west: number,
 *   east: number,
 *   tags: readonly { lng: number, half: number }[],
 * }} input `width` は地図の幅、`base` は線の余白、`edge` は名札と縁の隙間、`half` は名札の幅の半分
 * @returns {{ left: number, right: number }}
 */
export function fitSides({ width, base, edge, west, east, tags }) {
  const span = east - west;
  const placed = tags.map((tag) => ({ at: span > 0 ? (tag.lng - west) / span : 0.5, half: Math.max(0, tag.half) }));
  let left = base;
  let right = base;
  for (let round = 0; round < 8; round += 1) {
    const inner = width - left - right;
    // 地図が名札より狭いときは、測り直しても収まらない。両側に一番広い名札のぶんを空けて終える
    if (inner <= 0) {
      const widest = Math.max(0, ...placed.map((tag) => tag.half));
      const both = Math.ceil(Math.max(base, edge + widest));
      return { left: both, right: both };
    }
    left = Math.max(base, ...placed.map((tag) => edge + tag.half - tag.at * inner));
    right = Math.max(base, ...placed.map((tag) => edge + tag.half - (1 - tag.at) * inner));
  }
  return { left: Math.ceil(left), right: Math.ceil(right) };
}

/** 下へ返した名札を、ピンの足元を避けるために沈めてよい長さ（px）。これより深いなら持ち上げる */
const MAX_SINK = 32;

/**
 * 名札（出発・到着）が、案内のピンに隠れない置き方。**返すのは、ずらす量だけ**（px）。
 *
 * 名札はピンより奥に置いている（写真のピンを隠さないため）。そのため、地点のそばにピンがあると
 * **ピンが名札の字を隠した**（390px で「見本の■場所」・導入先の報告・2026-11-25）。
 *
 * 1. **横へずらす。**近いほうへ。ただし尖り（地点を指す所）が名札の中に残る範囲で、
 *    地図の縁から `edge` 以上離れたまま、ほかのピンにも重ならないこと
 * 2. それができなければ、**地点の下へ返す**（尖りは上を向く）。ピンは地点の上に立つので、
 *    下はたいてい空いている。持ち上げると上の隅の部品（「徒歩 12 分」など）に潜った（手元で撮って見つけた）
 * 3. 下も塞がっていれば（写真のピンが下にある・地図の下の縁を越える）、**ピンの上まで持ち上げる**
 *    （尖りは細い線で地点まで伸ばす）
 *
 * 避けるものには、ピンのほか地図の隅の部品（拡大の釦・帰属表示）も入れてよい。
 *
 * @param {{
 *   tag: { left: number, top: number, right: number, bottom: number },
 *   pins: readonly { left: number, top: number, right: number, bottom: number }[],
 *   width: number,
 *   height: number,
 *   edge: number,
 *   gap: number,
 *   tailInset: number,
 *   tail: number,
 * }} input `tag` はずらす前の名札の箱、`pins` は避けるものの箱（どちらも地図の左上からの px）。
 *   `width` `height` は地図の大きさ、`gap` はピンとの隙間、`tailInset` は尖りと名札の端との最小の距離、
 *   `tail` は名札の下端から尖りの先（地点）までの高さ
 * @returns {{ dx: number, stem: number, below: boolean }} `dx` は右へずらす量、`below` は地点の下へ返すか、
 *   `stem` は尖りを伸ばす長さ（上なら持ち上げた量、下へ返したなら、さらに沈めた量）
 */
export function dodgeTag({ tag, pins, width, height, edge, gap, tailInset, tail }) {
  const grown = pins.map((pin) => ({ left: pin.left - gap, top: pin.top - gap, right: pin.right + gap, bottom: pin.bottom + gap }));
  const covered = (/** @type {number} */ dx, /** @type {number} */ lift) =>
    grown.filter((pin) => tag.left + dx < pin.right && pin.left < tag.right + dx && tag.top - lift < pin.bottom && pin.top < tag.bottom - lift);
  if (covered(0, 0).length === 0) return { dx: 0, stem: 0, below: false };

  const reach = Math.max(0, (tag.right - tag.left) / 2 - tailInset);
  const sideways = grown
    .flatMap((pin) => [pin.right - tag.left, pin.left - tag.right])
    .filter((dx) => Math.abs(dx) <= reach && tag.left + dx >= edge && tag.right + dx <= width - edge)
    .filter((dx) => covered(dx, 0).length === 0)
    .sort((a, b) => Math.abs(a) - Math.abs(b));
  const nearest = sideways[0];
  if (nearest !== undefined) return { dx: Math.round(nearest), stem: 0, below: false };

  // 下へ返した箱：地点（名札の下端 + tail）から、さらに tail だけ下に上端が来る。
  // ピンの絵は尖りの先より少し下まである（影）ので、掛かるなら少しだけ沈める（尖りの線を伸ばす）
  const drop = 2 * tail + (tag.bottom - tag.top);
  let sink = 0;
  for (let round = 0; round <= grown.length; round += 1) {
    const hit = covered(0, -(drop + sink));
    if (hit.length === 0) break;
    sink = Math.max(sink, ...hit.map((pin) => pin.bottom - (tag.top + drop)));
  }
  const clear = covered(0, -(drop + sink)).length === 0;
  if (clear && sink <= MAX_SINK && tag.bottom + drop + sink <= height - edge) return { dx: 0, stem: Math.ceil(sink), below: true };

  // 持ち上げた先で別のピンに当たれば、その上へ。ピンの数より多くは回らない
  let lift = 0;
  for (let round = 0; round <= grown.length; round += 1) {
    const hit = covered(0, lift);
    if (hit.length === 0) break;
    lift = Math.max(lift, ...hit.map((pin) => tag.bottom - pin.top));
  }
  return { dx: 0, stem: Math.ceil(lift), below: false };
}

/**
 * 経路ぜんぶが収まる範囲。**座標が無ければ `null`。**
 * `[0,0]` へ寄せない（アフリカ沖の海へ飛ばされると、間違いだと気づきにくい）。
 *
 * @param {any} data GeoJSON
 * @returns {[[number, number], [number, number]] | null} `[[西,南],[東,北]]`
 */
export function routeBounds(data) {
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;

  const visit = (/** @type {any} */ value) => {
    if (!Array.isArray(value)) return;
    if (typeof value[0] === "number" && typeof value[1] === "number") {
      west = Math.min(west, value[0]);
      east = Math.max(east, value[0]);
      south = Math.min(south, value[1]);
      north = Math.max(north, value[1]);
      return;
    }
    for (const child of value) visit(child);
  };

  for (const feature of features(data)) visit(feature?.geometry?.coordinates);

  if (west === Infinity) return null;
  return [
    [west, south],
    [east, north],
  ];
}
