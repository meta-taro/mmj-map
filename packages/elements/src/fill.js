/**
 * 面を値で塗り分ける（浸水深・地盤・震度・土砂災害の区域）。**ここは純粋関数。**
 *
 * ## 色はこちらで作らない
 *
 * ハザードマップの配色は、**国や自治体が決めた意味のある色**です
 * （浸水深の青、土砂災害の黄と赤）。**独自配色に置き換えると誤読を生みます**
 * ——`CLAUDE.md`「外界が色を決めているものは、配色ルールの適用外」。
 *
 * だから `steps` は**置く側が渡すもの**で、MMJ は並べ替えて描くだけです。
 *
 * ## MMJ は判断しない
 *
 * **「ここは危ない」とも「逃げろ」とも言いません。**渡された値を、
 * 渡された色で塗るところまでです（PRD §3 /
 * `docs/elements/README.md` の「防災・避難で使うときの約束」）。
 */

import { CIRCLE_DEFAULTS, labelLayer } from "./circle.js";
import { blurRaster, FILL_BLUR, labelPoints, prepareAreas, SHAPES } from "./fill-blur.js";

/** 既定値。**色は持たない**（置く側が渡す）ので、ここにあるのは濃さだけ */
export const FILL_DEFAULTS = {
  /**
   * 透かし具合。**下の地図が読めなくなると、避難に使えない。**
   * 道と建物が透けて見える濃さに置いている。**実測で詰め直すこと。**
   */
  opacity: 0.55,
};

/** 札の絵の一辺（px・`pixelRatio` 2 で描く）と、角の丸み */
const BADGE_SIDE = 32;
const BADGE_RADIUS = 10;

/**
 * 名札の札（区域の色の角丸に、濃い字）。
 *
 * **地図の地名は明るい灰の字**なので、名札を同じ字で出すと「大阪市 300円」が
 * 「豊中市」と同じ重さに見える。**札の色は区域の塗りと同じ式**で付ける（絵は 1 枚・SDF で色を後から付ける）。
 */
export const FILL_BADGE = {
  imageId: "mmj-fill-badge",
  /** 濃い字。**塗りの色は置く側が選ぶ**ので、明るい色にも暗めの色にも読める濃さにする */
  textColor: "#14181d",
  textSize: 14,
  /** 字のまわりの余白（px・上 右 下 左） */
  padding: [3, 7, 3, 7],
  imageOptions: {
    sdf: true,
    pixelRatio: 2,
    // **角は伸ばさず、まん中だけ伸ばす**（字の長さに合わせて横に伸びても、角が潰れない）
    stretchX: [[BADGE_RADIUS, BADGE_SIDE - BADGE_RADIUS]],
    stretchY: [[BADGE_RADIUS, BADGE_SIDE - BADGE_RADIUS]],
    content: [BADGE_RADIUS, BADGE_RADIUS, BADGE_SIDE - BADGE_RADIUS, BADGE_SIDE - BADGE_RADIUS],
  },
};

/**
 * 札の絵（角丸の四角）。**SDF**（縁までの距離で濃さを決める）なので、色は `icon-color` で後から付く。
 * MapLibre の SDF は濃さ 192 前後を縁として描く。
 * @returns {{ width: number, height: number, data: Uint8Array }}
 */
export function badgeImage() {
  const side = BADGE_SIDE;
  const data = new Uint8Array(side * side * 4);
  const inner = side / 2 - BADGE_RADIUS - 1;
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      // 角丸の四角までの符号付き距離（内側が正）
      const dx = Math.max(Math.abs(x + 0.5 - side / 2) - inner, 0);
      const dy = Math.max(Math.abs(y + 0.5 - side / 2) - inner, 0);
      const distance = BADGE_RADIUS - Math.hypot(dx, dy);
      const alpha = Math.round(Math.min(255, Math.max(0, 192 + distance * 24)));
      data[(y * side + x) * 4 + 3] = alpha;
    }
  }
  return { width: side, height: side, data };
}

/**
 * 札に載せた名札の layer。**札の色は塗りと同じ式**（名札の点も色を決める値を持つ）。
 * @param {string} id
 * @param {unknown} color 塗りの色（式か色）
 */
function badgeLabelLayer(id, color) {
  return {
    id: `${id}-label`,
    type: "symbol",
    source: id,
    filter: ["==", ["geometry-type"], "Point"],
    layout: {
      "text-field": ["get", "label"],
      "text-font": [CIRCLE_DEFAULTS.font],
      "text-size": FILL_BADGE.textSize,
      "icon-image": FILL_BADGE.imageId,
      "icon-text-fit": "both",
      "icon-text-fit-padding": FILL_BADGE.padding,
      // **重なったら出さない**（重ねて読めなくしない）。地名には勝つ（名札の layer は上に置く）
      "text-allow-overlap": false,
      "icon-allow-overlap": false,
      // **となりの区域の札とぶつかったら、上下左右へずらして両方出す**（市とその外の札は近くに来やすい）
      "text-variable-anchor": ["center", "bottom", "top", "right", "left"],
      "text-radial-offset": 1.6,
    },
    paint: {
      "icon-color": color,
      "text-color": FILL_BADGE.textColor,
    },
  };
}

/**
 * 色として通してよい形か。
 *
 * **スタイルへそのまま渡る値**なので、`url(...)` のようなものを
 * 入れられる経路を作らない。**迷ったら通さない。**
 *
 * @param {string} value
 */
function isColorLike(value) {
  // `;` `{` `}` を含むものは、そもそも色ではない
  if (/[;{}]/.test(value)) return false;
  if (/^#[0-9a-f]{3,8}$/i.test(value)) return true;
  // 関数形は rgb / rgba / hsl / hsla だけに限る
  if (/^(rgb|rgba|hsl|hsla)\([^()]*\)$/i.test(value)) return true;
  // 色の名前（`rebeccapurple` など）。**英字だけ**に限る
  return /^[a-z]+$/i.test(value);
}

/**
 * `steps` の指定を読む。**「しきい値:色」の組。**
 *
 *     steps="0.5:#cfe8ff,1:#8ec6ff,3:#3b82f6,5:#1e3a8a"
 *
 * **小さい順に並べ直す。**MapLibre の `step` は昇順でないと落ちる。
 * **壊れた組は飛ばす**（1 か所の書き間違いで、面が丸ごと消えるほうが分かりにくい）。
 *
 * @param {string | null | undefined} attribute
 * @returns {{ at: number, color: string }[]}
 */
export function parseSteps(attribute) {
  if (typeof attribute !== "string" || attribute.trim() === "") return [];

  /** @type {{ at: number, color: string }[]} */
  const steps = [];
  for (const chunk of attribute.split(",")) {
    const at = chunk.indexOf(":");
    if (at < 0) continue;
    const head = chunk.slice(0, at).trim();
    const value = head === "" ? Number.NaN : Number(head);
    const color = chunk.slice(at + 1).trim();
    if (!Number.isFinite(value) || color === "" || !isColorLike(color)) continue;
    steps.push({ at: value, color });
  }
  return steps.sort((a, b) => a.at - b.at);
}

/**
 * 面の source / layer を組む。
 *
 * **ベース地図には触らない**（D-001・データを持たない）。別 source を重ねるだけ。
 *
 * ## 名前の付いた範囲（`color`・`blur`・`labelKey`）
 *
 * 「守谷市」「つくば駅周辺」のような範囲は、値で塗り分けない。**色を 1 つ**渡す
 * （`steps` と `valueKey` の代わり）。`blur`（m）で縁から外へ薄くし、
 * `labelKey` の属性を名札にする。**ぼかしと名札には形そのものが要る**ので、
 * `src` に URL ではなく GeoJSON を渡す（要素の側で取ってから渡す）。仕組みは `fill-blur.js`。
 *
 * @param {{
 *   id: string,
 *   src: string | object,
 *   valueKey?: string,
 *   steps?: readonly { at: number, color: string }[],
 *   exact?: boolean,
 *   outline?: string,
 *   color?: string,
 *   opacity?: number,
 *   attribution?: string,
 *   blur?: number,
 *   labelKey?: string,
 * }} input
 * @returns {{ sourceId: string, source: any, layers: any[], raster?: any, images?: { id: string, image: { width: number, height: number, data: Uint8Array }, options: any }[] }}
 */
export function buildFillSpec(input) {
  if (!input.id) throw new Error("id が要ります（source 名が衝突すると後勝ちで消えます）");
  if (!input.src) throw new Error("src が要ります（面の GeoJSON の URL）");
  const color = fillColor(input);

  const attribution = typeof input.attribution === "string" ? input.attribution.trim() : "";
  const blur = typeof input.blur === "number" && Number.isFinite(input.blur) && input.blur > 0 ? input.blur : 0;
  const labelKey = typeof input.labelKey === "string" ? input.labelKey.trim() : "";
  const opacity =
    typeof input.opacity === "number" ? input.opacity : blur > 0 ? FILL_BLUR.opacity : FILL_DEFAULTS.opacity;
  const source = (/** @type {unknown} */ data) => ({
    type: "geojson",
    data,
    // **出典と時点は、地図の中に出す。**持ち出された先では配布元の頁は付いて来ない
    ...(attribution === "" ? {} : { attribution }),
  });
  const fill = {
    id: `${input.id}-fill`,
    type: "fill",
    source: input.id,
    // **下の地図が読めなくなると、避難に使えない**
    paint: { "fill-color": color, "fill-opacity": opacity },
  };
  const outline = outlineLayer(input.id, input.outline, color);

  if (blur === 0 && labelKey === "") {
    return { sourceId: input.id, source: source(input.src), layers: [fill, ...outline] };
  }

  if (typeof input.src === "string") {
    throw new Error("blur と label-key には形そのものが要ります（src の URL を取ってから GeoJSON で渡してください）");
  }
  const prepared = prepareAreas(input.src);
  if (prepared === null) throw new Error("描ける形がありません（Polygon / MultiPolygon が 0 件）");

  const labels = labelKey === "" ? [] : labelPoints(prepared.data, labelKey, input.valueKey);
  const label = labels.length > 0 ? [labelLayer(input.id)] : [];

  if (blur === 0) {
    const data = { type: "FeatureCollection", features: [...prepared.data.features, ...labels] };
    const shapes = outline.length > 0 ? [{ ...outline[0], filter: SHAPES }] : [];
    const layers = [{ ...fill, filter: SHAPES }, ...shapes];
    if (labels.length === 0) return { sourceId: input.id, source: source(data), layers };
    // **名札は区域の色の札に載せる。**地図の地名と同じ字で出すと、金額が地名に埋もれる
    const badge = { id: FILL_BADGE.imageId, image: badgeImage(), options: FILL_BADGE.imageOptions };
    return { sourceId: input.id, source: source(data), layers: [...layers, badgeLabelLayer(input.id, color)], images: [badge] };
  }

  // **ぼかした範囲は、地表に貼った 1 枚の画像で描く**（濃さは形までの距離で決める。`fill-blur.js`）。
  // 名札（と出典）は、これまでどおり GeoJSON の source に載せる
  const rasterId = `${input.id}-blur`;
  const raster = { sourceId: rasterId, color, ...blurRaster(prepared.data, blur) };
  const layer = {
    id: rasterId,
    type: "raster",
    source: rasterId,
    paint: { "raster-opacity": opacity, "raster-resampling": "linear", "raster-fade-duration": 0 },
  };
  return {
    sourceId: input.id,
    source: source({ type: "FeatureCollection", features: labels }),
    raster,
    layers: [layer, ...label],
  };
}

/** 縁の線の太さ（px）。**となりの区域との境が読める**細さ */
const OUTLINE_WIDTH = 2;

/**
 * 区域の縁の線。**塗りは半透明なので、となりと色が近いと、どこで変わるかが読めない。**
 *
 * `outline` が無ければ描かない（これまでと同じ）。空なら塗りと同じ色を透かさずに、
 * 色を渡せばその色で引く。**ぼかした範囲には引かない**（縁をぼかしているので、線と食い違う）。
 *
 * @param {string} id
 * @param {string | undefined} outline
 * @param {unknown} paintColor
 * @returns {any[]}
 */
function outlineLayer(id, outline, paintColor) {
  if (typeof outline !== "string") return [];
  const color = outline.trim();
  // **スタイルへそのまま渡る値**なので、色に見えないものは通さない
  if (color !== "" && !isColorLike(color)) throw new Error(`outline を色として読めません: ${color}`);
  return [
    {
      id: `${id}-outline`,
      type: "line",
      source: id,
      paint: { "line-color": color === "" ? paintColor : color, "line-width": OUTLINE_WIDTH, "line-opacity": 1 },
    },
  ];
}

/**
 * 塗りの色。**`color` が 1 つ**なら範囲の色、無ければ `steps` で値を塗り分ける。
 * @param {{ color?: string, valueKey?: string, steps?: readonly { at: number, color: string }[], exact?: boolean }} input
 * @returns {unknown}
 */
export function fillColor(input) {
  if (typeof input.color === "string" && input.color.trim() !== "") {
    const color = input.color.trim();
    // **スタイルへそのまま渡る値**なので、色に見えないものは通さない
    if (!isColorLike(color)) throw new Error(`color を色として読めません: ${color}`);
    return color;
  }
  if (!input.valueKey) throw new Error("value-key が要ります（どの属性で塗り分けるか）");
  if (!Array.isArray(input.steps) || input.steps.length === 0) {
    throw new Error("steps が要ります（例: 0.5:#cfe8ff,3:#3b82f6）");
  }
  if (input.exact === true) return exactColor(input.valueKey, input.steps);
  // **最初のしきい値より下は塗らない。**0.1m の浸水を薄い青で塗ると、
  // **浸水していない場所と見分けがつかない**まま色だけが付く。
  // 値が無い地物も同じ（`to-number` の既定を -1 にして、必ず下へ落とす）
  /** @type {any[]} */
  const color = ["step", ["to-number", ["get", input.valueKey], -1], "transparent"];
  for (const step of input.steps) color.push(step.at, step.color);
  return color;
}

/**
 * **決まった値で分かれる面**（配達料・交通費の区域）の色。値が一致したものだけ塗る。
 *
 * 区間（`step`）で塗ると、2000 円の区域が 1000 円の色で塗られる。
 * **同じ値が 2 度あれば、先のものだけ使う**（MapLibre の `match` は重なると式ごと落ちる）。
 *
 * @param {string} valueKey
 * @param {readonly { at: number, color: string }[]} steps
 */
function exactColor(valueKey, steps) {
  /** @type {any[]} */
  const color = ["match", ["to-number", ["get", valueKey], -1]];
  const seen = new Set();
  for (const step of steps) {
    if (seen.has(step.at)) continue;
    seen.add(step.at);
    color.push(step.at, step.color);
  }
  color.push("transparent");
  return color;
}

/**
 * 凡例に出す項目。**色だけ出しても、濃い青が何メートルかは誰にも分からない。**
 *
 * 区間で読ませ、**最後は「以上」**にする
 * （上限を書くと、そこで終わると読めてしまう）。
 *
 * **`exact` なら値そのものを並べる。**配達料を「1000 〜 3000」と出すと、
 * その間の金額があるように読めてしまう。`unit` は数の後ろにそのまま付け、桁は区切る。
 *
 * @param {readonly { at: number, color: string }[]} steps **昇順であること**
 * @param {{ exact?: boolean, unit?: string }} [options]
 * @returns {{ label: string, color: string }[]}
 */
export function legendItems(steps, options = {}) {
  if (!Array.isArray(steps)) return [];
  const unit = typeof options.unit === "string" ? options.unit.trim() : "";
  const show = (/** @type {number} */ value) => `${value.toLocaleString("ja-JP")}${unit}`;
  if (options.exact === true) {
    const seen = new Set();
    return steps.flatMap((step) => {
      if (seen.has(step.at)) return [];
      seen.add(step.at);
      return [{ label: show(step.at), color: step.color }];
    });
  }
  return steps.map((step, index) => {
    const next = steps[index + 1];
    return {
      label: next === undefined ? `${show(step.at)} 以上` : `${show(step.at)} 〜 ${show(next.at)}`,
      color: step.color,
    };
  });
}
