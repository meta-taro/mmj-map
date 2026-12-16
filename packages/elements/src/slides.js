/**
 * 地図を使ったスライド（`<mmj-slides>`）の判断。DOM は触らない。
 *
 * 1 枚ごとに「どこを・どの縮尺で・何年を」と見出しを持つ。送ると地図が動き、年が替わる。
 */

/** 次の 1 枚へ飛ぶのにかける時間（ms）。速すぎると、どこからどこへ動いたかが追えない */
const FLY_DURATION = 1500;

/**
 * @typedef {{ center?: [number, number], zoom?: number, time?: string, heading: string }} Slide
 */

/** @param {string | null | undefined} value */
function readNumber(value) {
  if (typeof value !== "string" || value.trim() === "") return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/**
 * 1 枚の書き方を読む。**読めない場所・縮尺は捨てる**（推測した所へ飛ばない）。
 * 書いていない所は持たない——前の 1 枚のまま動かさない。
 *
 * @param {{ center?: string | null, zoom?: string | null, time?: string | null, heading?: string | null }} input
 * @returns {Slide}
 */
export function readSlide(input) {
  /** @type {Slide} */
  const slide = { heading: (input.heading ?? "").trim() };
  const parts = (input.center ?? "").split(",").map((part) => readNumber(part));
  const [lng, lat] = parts;
  if (parts.length === 2 && lng !== undefined && lat !== undefined && Math.abs(lng) <= 180 && Math.abs(lat) <= 90) {
    slide.center = [lng, lat];
  }
  const zoom = readNumber(input.zoom);
  if (zoom !== undefined) slide.zoom = zoom;
  const time = (input.time ?? "").trim();
  if (time !== "") slide.time = time;
  return slide;
}

/**
 * 次（1）か前（-1）の何枚目か。**端では止まる**（最後で押して頭へ戻ると、発表の途中で表紙が出る）。
 * @param {number} count @param {number} current @param {1 | -1} direction
 */
export function stepSlide(count, current, direction) {
  return Math.min(Math.max(current + direction, 0), Math.max(count - 1, 0));
}

/**
 * 押されたキーで何をするか。**使わないキーは奪わない**（Tab・文字）。
 * 発表用のリモコンは PageUp・PageDown を送る。
 *
 * @param {string} key
 * @returns {{ step: 1 | -1 } | { to: "first" | "last" } | null}
 */
export function keyAction(key) {
  if (["ArrowRight", "ArrowDown", "PageDown", " "].includes(key)) return { step: 1 };
  if (["ArrowLeft", "ArrowUp", "PageUp"].includes(key)) return { step: -1 };
  if (key === "Home") return { to: "first" };
  if (key === "End") return { to: "last" };
  return null;
}

/**
 * 指で払った向き。左へ払えば次（1）、右へ払えば前（-1）。
 * **短い動き・縦の動きは送らない**（説明文を読むためのスクロールと取り違えない）。
 *
 * @param {number} dx @param {number} dy @param {number} threshold
 * @returns {1 | -1 | 0}
 */
export function swipeDirection(dx, dy, threshold) {
  if (Math.abs(dx) < threshold || Math.abs(dy) > Math.abs(dx)) return 0;
  return dx < 0 ? 1 : -1;
}

/**
 * 地図をどう動かすか。場所も縮尺も無ければ動かさない。
 * **動きを減らす設定の人には飛ばさない**（その場で切り替える）。
 *
 * @param {Slide} slide @param {boolean} reduceMotion
 * @returns {{ center?: [number, number], zoom?: number, duration: number } | null}
 */
export function cameraFor(slide, reduceMotion) {
  if (slide.center === undefined && slide.zoom === undefined) return null;
  return {
    ...(slide.center === undefined ? {} : { center: slide.center }),
    ...(slide.zoom === undefined ? {} : { zoom: slide.zoom }),
    duration: reduceMotion ? 0 : FLY_DURATION,
  };
}

/**
 * これより広い地図では、札を右上に置く（px）。左上の凡例（最大 ~180px）と、
 * 右上の札（340px）と、あいだの地図がそろって入る幅
 */
const WIDE_MAP = 720;

/**
 * 札をどの角に置くか（`position` を書かなかったとき）。
 * - **広い地図は右上。**左は凡例（左上）と `<mmj-timeline>`（左下）が使い、左に縦へ積むと短い地図で重なる
 * - **狭い地図は左下。**右上に置くと、左上の凡例と横で重なる。左下なら操作盤と同じ列に積める
 *
 * @param {number} mapWidth 地図の入れ物の幅（**窓の幅ではない**。地図は頁の一部に小さく置かれる）
 * @returns {"top-right" | "bottom-left"}
 */
export function slidesCorner(mapWidth) {
  return mapWidth >= WIDE_MAP ? "top-right" : "bottom-left";
}

/** 日本語の文字（かな・漢字・全角の記号）。この後ろの折り返しには空白を入れない */
const CJK_BEFORE_BREAK = /([　-ヿ㐀-鿿＀-￯])[ \t]*\n\s*/g;

/**
 * 説明文を段落に分ける（空行で区切る）。
 * **日本語の行の折り返しには空白を入れない。**HTML に書いた改行をそのまま空白にすると「でした。 次が」になる。
 * 英語の折り返しは空白 1 つ（語がくっつかないように）。
 *
 * @param {string} text
 * @returns {string[]}
 */
export function slideParagraphs(text) {
  return text
    .split(/\n\s*\n/)
    .map((part) => part.trim().replace(CJK_BEFORE_BREAK, "$1").replace(/\s+/g, " "))
    .filter((part) => part !== "");
}

/** これより低い地図では、凡例を見出しだけに畳んで始める（px） */
const SHORT_MAP = 560;

/**
 * 凡例を開いて始めるか。**低い地図では畳む**——凡例・時間の操作盤・札を全部広げると、
 * 携帯（地図の高さ 480px）で互いに重なり、凡例の最後の行が読めなかった。見出しを押せば開く。
 * @param {number} mapHeight 地図の入れ物の高さ
 */
export function legendStartsOpen(mapHeight) {
  return mapHeight >= SHORT_MAP;
}

/** 札の幅の上限（px） */
const CARD_MAX = 340;

/** 右の操作の列（拡大・縮小・全画面の釦）と、その余白のぶん（px） */
const RIGHT_COLUMN = 70;

/**
 * 札の幅。**右の操作の列にかからない幅**にする（狭い地図で、全画面の釦に札がかかった）。
 * @param {number} mapWidth 地図の入れ物の幅
 */
export function cardWidth(mapWidth) {
  return Math.max(0, Math.min(CARD_MAX, mapWidth - RIGHT_COLUMN));
}
