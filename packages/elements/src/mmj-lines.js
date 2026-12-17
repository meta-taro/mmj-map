/**
 * `<mmj-lines>` — 線を、線ごとの色で描く（バスの系統・配達の道順・散歩道）。
 *
 * ```html
 * <mmj-map tiles="..." style-url="...">
 *   <mmj-lines src="./bus-routes.geojson" color-key="color" label-key="name"></mmj-lines>
 * </mmj-map>
 * ```
 *
 * **線の中身は MMJ が持たない。**使う側が GeoJSON で渡す。色も線が持つ値を使う
 * （**MMJ は色を作らない**。読めない色はサイトのテーマカラーで描く）。
 *
 * 線を押すと、その線が太くなり、名前（`label-key`）が吹き出しに出る。
 * 押した線は `mmj-lines-click` イベントで頁へ渡す（`detail.properties`）。
 */
import { buildPopupOptions } from "./attrs.js";
import { buildLinesLayers, isCoveredByOther } from "./lines.js";
import { ensurePopupContrast, popupColorsFrom } from "./popup-dom.js";
import { pickEntries } from "./pick.js";
import { PICK_CORNER, closeOnEscape, mountPicker } from "./pick-dom.js";
import { whenStyleReady } from "./style-ready.js";

/** 既定の線の太さ（px） */
const DEFAULT_WIDTH = 4;

let serial = 0;

/** @param {string | null} value @param {number} fallback */
function readWidth(value, fallback) {
  const parsed = Number(value);
  return value !== null && Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export class MmjLines extends HTMLElement {
  /** @type {(() => void) | null} */
  stopWaiting = null;

  /** @type {any} */
  attachedMap = null;

  /** @type {any} */
  owner = null;

  /** @type {string | null} */
  sourceId = null;

  /** @type {any} */
  popup = null;

  /** @type {((event: any) => void) | null} */
  onClick = null;

  /** キーボードで線を選ぶ一覧（地図の操作盤） @type {any} */
  picker = null;

  connectedCallback() {
    const parent = this.closest("mmj-map");
    if (!parent) return void console.error("[mmj-lines] <mmj-map> の中に置いてください");
    this.owner = parent;
    const map = /** @type {any} */ (parent).map;
    if (map) return void this.#attach(map);
    // **外されたら待つのをやめる。**待ちを残すと、外して戻したときに 2 回付く
    const onReady = (/** @type {any} */ event) => this.#attach(event.detail.map);
    parent.addEventListener("mmj-ready", onReady, { once: true });
    this.stopWaiting = () => parent.removeEventListener("mmj-ready", onReady);
  }

  disconnectedCallback() {
    this.stopWaiting?.();
    this.stopWaiting = null;
    const map = this.attachedMap;
    this.attachedMap = null;
    this.popup?.remove();
    this.popup = null;
    if (map && this.picker) map.removeControl(this.picker);
    this.picker = null;
    if (!map || this.sourceId === null) return;
    // **付けた順の逆で外す。**layer を残したまま source を消すと地図が落ちる
    try {
      if (this.onClick) map.off("click", this.sourceId, this.onClick);
      for (const id of [`${this.sourceId}-focus`, this.sourceId, `${this.sourceId}-casing`]) {
        if (map.getLayer(id)) map.removeLayer(id);
      }
      if (map.getSource(this.sourceId)) map.removeSource(this.sourceId);
    } catch (error) {
      console.error("[mmj-lines] 外せませんでした", error);
    }
    this.sourceId = null;
  }

  /** @param {any} map */
  #attach(map) {
    this.attachedMap = map;
    this.style.display = "none";
    this.stopWaiting = whenStyleReady(map, () => this.#add(map));
  }

  /** @param {any} map */
  #add(map) {
    const src = this.getAttribute("src");
    if (!src) return void console.error("[mmj-lines] src（線の GeoJSON）が要ります");
    const id = this.getAttribute("layer-id") || `mmj-lines-${++serial}`;
    const fallback = this.getAttribute("color") ?? /** @type {any} */ (this.owner)?.accent ?? "#8fa9b8";
    try {
      // **id を振る。**押した線だけを太くするのに要る
      map.addSource(id, { type: "geojson", data: new URL(src, document.baseURI).href, generateId: true });
      const layers = buildLinesLayers({
        id,
        colorKey: this.getAttribute("color-key") || "color",
        fallback,
        width: readWidth(this.getAttribute("width"), DEFAULT_WIDTH),
      });
      for (const layer of layers) map.addLayer(layer);
      this.sourceId = id;
    } catch (error) {
      return void console.error("[mmj-lines] 描けませんでした", error);
    }
    this.#listen(map, id);
  }

  /**
   * 押した線を太くし、名前を出す。**名前は文字として入れる**（HTML として読まない）。
   * キーボードでは、地図の左下の一覧（Tab で届いたときだけ見える）から同じものを開く。
   * @param {any} map @param {string} id
   */
  #listen(map, id) {
    const labelKey = this.getAttribute("label-key") || "name";
    this.onClick = (/** @type {any} */ event) => {
      const feature = event.features?.[0];
      if (!feature) return;
      // **停留所を押したときは、停留所に譲る**（線の吹き出しを重ねない）
      const hits = map.queryRenderedFeatures(event.point).map((/** @type {any} */ hit) => hit.layer.id);
      if (isCoveredByOther(hits, id)) return;
      this.#open(map, id, feature, event.lngLat);
    };
    map.on("click", id, this.onClick);
    map.on("mouseenter", id, () => (map.getCanvas().style.cursor = "pointer"));
    map.on("mouseleave", id, () => (map.getCanvas().style.cursor = ""));
    this.picker = mountPicker({
      noun: "線",
      colors: popupColorsFrom(this.owner),
      read: () =>
        pickEntries(map.queryRenderedFeatures({ layers: [id] }), {
          labelOf: (feature) => feature.properties?.[labelKey],
          center: map.getCenter().toArray(),
        }),
      onPick: (entry) => this.#open(map, id, entry.feature, entry.lngLat),
    });
    map.addControl(this.picker, PICK_CORNER);
  }

  /**
   * 線を太くし、名前を吹き出しで出す。押したときも、一覧から選んだときもここを通る。
   * @param {any} map @param {string} id @param {any} feature @param {any} lngLat
   * @returns {any} 開いた吹き出し。名前が無ければ null
   */
  #open(map, id, feature, lngLat) {
    const labelKey = this.getAttribute("label-key") || "name";
    map.setFilter(`${id}-focus`, ["==", ["id"], feature.id ?? -1]);
    this.dispatchEvent(new CustomEvent("mmj-lines-click", { detail: { properties: feature.properties }, bubbles: true }));
    const name = String(feature.properties?.[labelKey] ?? "");
    const maplibregl = /** @type {any} */ (window).maplibregl;
    if (name === "" || !maplibregl?.Popup) return null;
    const body = document.createElement("div");
    body.textContent = name;
    const className = ensurePopupContrast(popupColorsFrom(this.owner));
    this.popup?.remove();
    this.popup = new maplibregl.Popup({ ...buildPopupOptions(className), offset: 8 })
      .setLngLat(lngLat)
      .setDOMContent(body)
      .addTo(map);
    closeOnEscape(this.popup);
    return this.popup;
  }
}
