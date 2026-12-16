/**
 * `<mmj-chart>` — 国や地域の上に、小さなグラフ（棒・円）を置く。
 *
 * ```html
 * <mmj-map tiles="./tiles/world.pmtiles" style-url="./styles/modern-light.json">
 *   <mmj-chart src="./data/countries.geojson" kind="pie"
 *              keys="female,male" labels="女性,男性" colors="#d9485f,#3b6fd9"
 *              name-key="name_ja" at-keys="LABEL_X,LABEL_Y" unit="人"
 *              legend="人口の男女比（2023 年）"
 *              attribution="出典：世界銀行 World Development Indicators（CC BY 4.0）"></mmj-chart>
 * </mmj-map>
 * ```
 *
 * **数も色も導入する側が渡す。**MMJ は並べ方だけを持つ（色を作らない・数を持たない）。
 *
 * - `kind="bar"`（既定）は、**全部の場所で同じ物差し**の棒。`max` を渡せば物差しを固定できる
 *   （年を送って動かすときは固定する。年ごとに物差しが変わると、伸び縮みが比べられない）
 * - `kind="pie"` は、その場所の中での割合
 * - 引いて重なるときは、合計の大きい順に残し、重なるものは隠す
 * - **キーボードで届き、値を読み上げる。**マウスを載せても同じ文が出る
 * - 出典（`attribution`）は地図の帰属表示に並べる。資料として持ち出されても出典が付いて行く
 *
 * 判断は `chart.js` にある。ここは地図に付けて、描き直すだけ。
 */
import { buildChartItems, parseList, placeWithoutOverlap } from "./chart.js";
import { renderChart, renderChartLegend, updateChart } from "./chart-dom.js";
import { popupColorsFrom } from "./popup-dom.js";
import { whenStyleReady } from "./style-ready.js";

let serial = 0;
/** グラフどうしのあいだ（px）。詰めすぎると、どの国のグラフか読めない */
const GAP = 4;

/**
 * @param {string | null} value
 * @returns {number | undefined}
 */
function readNumber(value) {
  if (typeof value !== "string" || value.trim() === "") return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export class MmjChart extends HTMLElement {
  static get observedAttributes() {
    // **年を送るときに書き換わるもの。**形は取り直さず、描き直すだけにする
    return ["keys", "labels", "colors", "max", "kind", "size", "unit", "legend"];
  }

  /** @type {(() => void) | null} */
  stopWaiting = null;

  /** @type {any} */
  attachedMap = null;

  /** @type {any} */
  owner = null;

  /** 取った GeoJSON（描き直しで使い回す） @type {any} */
  data = null;

  /**
   * 置いたグラフ。**場所と名前で引く**（年を送っても同じ国の要素を使い回すため）
   * @type {Map<string, { marker: any, width: number, height: number, total: number, anchor: string, at: [number, number] }>}
   */
  markers = new Map();

  /** 取り直しの世代。**付け直すたびに進め、古い取得の続きを捨てる** */
  generation = 0;

  /** 描き直しを 1 回にまとめる印。年を送ると keys・labels・colors が続けて変わる */
  redrawQueued = false;

  /** @type {HTMLElement | null} */
  legend = null;

  /** 帰属表示のための source の id @type {string | null} */
  sourceId = null;

  /** @type {(() => void) | null} */
  stopListening = null;

  connectedCallback() {
    const parent = this.closest("mmj-map");
    if (!parent) return void console.error("[mmj-chart] <mmj-map> の中に置いてください");
    this.owner = parent;

    const map = /** @type {any} */ (parent).map;
    if (map) return void this.#attach(map);
    const onReady = (/** @type {any} */ event) => this.#attach(event.detail.map);
    parent.addEventListener("mmj-ready", onReady, { once: true });
    this.stopWaiting = () => parent.removeEventListener("mmj-ready", onReady);
  }

  disconnectedCallback() {
    this.generation += 1;
    this.stopWaiting?.();
    this.stopWaiting = null;
    this.stopListening?.();
    this.stopListening = null;
    this.#clear();
    const map = this.attachedMap ?? /** @type {any} */ (this.owner)?.map;
    this.attachedMap = null;
    if (map && this.sourceId !== null) {
      try {
        if (map.getLayer(this.sourceId)) map.removeLayer(this.sourceId);
        if (map.getSource(this.sourceId)) map.removeSource(this.sourceId);
      } catch (error) {
        console.error("[mmj-chart] 外せませんでした", error);
      }
    }
    this.sourceId = null;
    this.data = null;
  }

  attributeChangedCallback() {
    if (!this.attachedMap || !this.data || this.redrawQueued) return;
    // **続けて変わる属性を 1 回で描く。**keys だけ先に変わった所で描くと、色や名札が足りずに崩れる
    this.redrawQueued = true;
    queueMicrotask(() => {
      this.redrawQueued = false;
      if (this.attachedMap && this.data) this.#draw(this.attachedMap);
    });
  }

  /** @param {any} map */
  #attach(map) {
    this.attachedMap = map;
    this.style.display = "none";
    this.stopWaiting = whenStyleReady(map, () => void this.#load(map));
  }

  /** @param {any} map */
  async #load(map) {
    const run = this.generation;
    const src = this.getAttribute("src") ?? "";
    if (src === "") return void console.error("[mmj-chart] src に GeoJSON の場所を書いてください");
    try {
      const response = await fetch(src);
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      this.data = await response.json();
    } catch (error) {
      // **推測した数を描かない。**取れなければ何も描かず、理由を残す
      return void console.error(`[mmj-chart] 数を取れませんでした: ${src}`, error);
    }
    // **外して付け直したあいだに取れたものは捨てる。**付け直した側が取り直している
    if (!this.isConnected || run !== this.generation) return;

    this.#addAttribution(map);
    this.stopListening?.();
    const onMove = () => this.#arrange(map);
    map.on("moveend", onMove);
    this.stopListening = () => map.off("moveend", onMove);
    this.#draw(map);
  }

  /**
   * **出典を地図の帰属表示に並べる。**MapLibre は「使われている source」の出典だけを出すので、
   * 見えない layer を 1 つ付けて使っていることにする。
   * @param {any} map
   */
  #addAttribution(map) {
    const attribution = (this.getAttribute("attribution") ?? "").trim();
    if (attribution === "" || this.sourceId !== null) return;
    const id = this.getAttribute("layer-id") || `mmj-chart-${++serial}`;
    try {
      map.addSource(id, { type: "geojson", data: { type: "FeatureCollection", features: [] }, attribution });
      map.addLayer({ id, type: "circle", source: id, paint: { "circle-opacity": 0, "circle-radius": 0 } });
      this.sourceId = id;
    } catch (error) {
      console.error("[mmj-chart] 出典を出せませんでした", error);
    }
  }

  #clear() {
    for (const entry of this.markers.values()) entry.marker.remove();
    this.markers.clear();
    this.#clearLegend();
  }

  #clearLegend() {
    this.stopLifting?.();
    this.stopLifting = null;
    this.legend?.remove();
    this.legend = null;
  }

  /** @param {any} map */
  #draw(map) {
    const maplibregl = /** @type {any} */ (window).maplibregl;
    if (!maplibregl) return void console.error("[mmj-chart] MapLibre が読み込まれていません");

    let items;
    try {
      items = buildChartItems(this.data, {
        keys: parseList(this.getAttribute("keys")),
        colors: parseList(this.getAttribute("colors")),
        labels: parseList(this.getAttribute("labels")),
        nameKey: this.getAttribute("name-key") ?? "name",
        atKeys: parseList(this.getAttribute("at-keys")),
      });
    } catch (error) {
      return void console.error("[mmj-chart]", /** @type {Error} */ (error).message);
    }

    const kind = /** @type {"bar" | "pie"} */ (this.getAttribute("kind") === "pie" ? "pie" : "bar");
    const size = readNumber(this.getAttribute("size")) ?? 36;
    const unit = this.getAttribute("unit") ?? "";
    const colors = popupColorsFrom(this.owner);
    const fixedMax = readNumber(this.getAttribute("max"));
    // **0 以下の max は無いものとして扱う**（全部の棒が消えて、「数が無い」と読まれる）
    const max =
      fixedMax !== undefined && fixedMax > 0
        ? fixedMax
        : Math.max(0, ...items.flatMap((item) => item.values.map((entry) => entry.value ?? 0)));
    const options = { kind, max, size, unit, outline: colors.border };
    // **棒は地面に立てる**（点の真上に）。円は点の真ん中に
    const anchor = kind === "bar" ? "bottom" : "center";

    /** @type {typeof this.markers} */
    const next = new Map();
    for (const item of items) {
      const key = `${item.at[0]},${item.at[1]}|${item.name}`;
      const existing = this.markers.get(key);
      if (existing && existing.anchor === anchor) {
        // **同じ国の要素はそのまま使い、中身だけ替える**（Tab の居場所と読み上げを保つ）
        const drawn = updateChart(existing.marker.getElement(), item, options);
        next.set(key, { ...existing, width: drawn.width, height: drawn.height, total: item.total });
        this.markers.delete(key);
        continue;
      }
      const drawn = renderChart(item, options);
      const marker = new maplibregl.Marker({ element: drawn.element, anchor }).setLngLat(item.at).addTo(map);
      next.set(key, { marker, width: drawn.width, height: drawn.height, total: item.total, anchor, at: item.at });
    }
    // この年に数の無くなった場所は外す
    for (const entry of this.markers.values()) entry.marker.remove();
    this.markers = next;

    this.#clearLegend();
    this.#showLegend(map, items[0]?.values ?? [], kind, colors);
    this.#arrange(map);
  }

  /**
   * **重なるものを隠す。**合計の大きい順に残す。隠したものはキーボードでも届かなくする
   * （見えないものに Tab が止まると、どこにいるか分からなくなる）。
   * @param {any} map
   */
  #arrange(map) {
    const entries = [...this.markers.values()];
    const boxes = entries.map((entry, index) => {
      const point = map.project(entry.at);
      const top = entry.anchor === "bottom" ? point.y - entry.height : point.y - entry.height / 2;
      return {
        id: String(index),
        x: point.x - entry.width / 2,
        y: top,
        width: entry.width,
        height: entry.height,
        priority: entry.total,
      };
    });
    const shown = placeWithoutOverlap(boxes, GAP);
    entries.forEach((entry, index) => {
      const element = /** @type {HTMLElement} */ (entry.marker.getElement());
      const visible = shown.has(String(index));
      element.style.visibility = visible ? "" : "hidden";
      element.tabIndex = visible ? 0 : -1;
    });
  }

  /**
   * 凡例を出す。**`legend` を渡さなければ出さない**（見出しも単位も知らないまま色を並べると、
   * 読んだ人が意味を作ってしまう）。
   *
   * 左下に置く。左上は `<mmj-fill>` の凡例、右は MapLibre の操作と帰属表示が使う。
   *
   * @param {any} map
   * @param {import("./chart.js").ChartValue[]} values
   * @param {"bar" | "pie"} kind
   * @param {{ background: string, text: string, border: string }} colors
   */
  #showLegend(map, values, kind, colors) {
    const title = this.getAttribute("legend");
    if (title === null || title.trim() === "" || values.length === 0) return;
    const note = kind === "bar" ? "棒の高さは、全部の場所で同じ物差しです" : "円は、その場所の中での割合です";
    const box = renderChartLegend(title, values, colors, note);
    box.style.position = "absolute";
    box.style.left = "10px";
    box.style.zIndex = "2";
    map.getContainer().append(box);
    this.legend = box;

    // **帰属表示の上に載せる。**狭い画面では出典が 3〜4 行に折れて左端まで届き、
    // 下に固定した凡例が出典を隠した（390px で手元で実際に隠れた）。出典の高さに合わせて浮かせる
    // **左下の操作盤（縮尺・`<mmj-timeline>`）の上にも載せる。**同じ左下に重なると、操作盤が押せない
    const container = map.getContainer();
    const corners = /** @type {HTMLElement[]} */ (
      [".maplibregl-ctrl-bottom-right", ".maplibregl-ctrl-bottom-left"].map((selector) => container.querySelector(selector)).filter(Boolean)
    );
    const lift = () => {
      box.style.bottom = `${Math.max(0, ...corners.map((corner) => corner.offsetHeight)) + 10}px`;
    };
    lift();
    if (corners.length > 0 && typeof ResizeObserver === "function") {
      const observer = new ResizeObserver(lift);
      for (const corner of corners) observer.observe(corner);
      this.stopLifting = () => observer.disconnect();
    }
  }

  /** 凡例を帰属表示の上へ浮かせ続けるのをやめる口 @type {(() => void) | null} */
  stopLifting = null;
}
