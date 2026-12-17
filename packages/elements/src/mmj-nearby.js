/**
 * `<mmj-nearby>` — ある地点の周りの店を、ピンで出す。
 *
 * ```html
 * <mmj-map tiles="./tiles/japan.pmtiles" style-url="./styles/modern-dark.json" lang="en"
 *          center="139.7020,35.6950" zoom="16">
 *   <mmj-nearby center="139.7020,35.6950" radius="300" kinds="restaurant,convenience,pub,bar"></mmj-nearby>
 * </mmj-map>
 * ```
 *
 * **店のデータを渡さない。**地図と同じベースタイル（OpenStreetMap）から拾う（`nearby.js`）。
 * ピンを押すと、店の名前を頁の言語（`<mmj-map lang>`）で出す。
 *
 * 拾った一覧は `mmj-nearby` イベントで頁へ渡す（数える・並べるのは頁の側）:
 *
 * ```js
 * el.addEventListener("mmj-nearby", (e) => console.log(e.detail.places.length));
 * ```
 */
import { buildPopupOptions, parseLngLat } from "./attrs.js";
import { ensurePopupContrast, popupColorsFrom } from "./popup-dom.js";
import { pickEntries } from "./pick.js";
import { PICK_CORNER, closeOnEscape, mountPicker } from "./pick-dom.js";
import { readLanguage } from "./lang.js";
import { findNearby, readKinds } from "./nearby.js";
import { whenStyleReady } from "./style-ready.js";

/** 既定の半径（m）。**歩いて 4 分ほど**（80m/分） */
const DEFAULT_RADIUS = 300;
/** 既定で出すピンの数（近い順）。繁華街では 500m に 700 軒あり、全部出すと地図が埋まる */
const DEFAULT_LIMIT = 60;

/** 吹き出しを持ち上げる量（px）。**ピンは小さな丸**なので、目印の既定（24px）では浮きすぎる */
const PIN_OFFSET = 8;

let serial = 0;

/**
 * 正の数として読めなければ既定値
 * @param {string | null} value @param {number} fallback
 */
function readPositive(value, fallback) {
  if (typeof value !== "string" || value.trim() === "") return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export class MmjNearby extends HTMLElement {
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

  /** キーボードで店を選ぶ一覧（地図の操作盤） @type {any} */
  picker = null;

  connectedCallback() {
    const parent = this.closest("mmj-map");
    if (!parent) return void console.error("[mmj-nearby] <mmj-map> の中に置いてください");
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
    const map = this.attachedMap ?? /** @type {any} */ (this.owner)?.map;
    this.attachedMap = null;
    this.popup?.remove();
    this.popup = null;
    if (map && this.picker) map.removeControl(this.picker);
    this.picker = null;
    if (!map || this.sourceId === null) return;
    // **付けた順の逆で外す。**layer を残したまま source を消すと地図が落ちる
    try {
      if (this.onClick) map.off("click", this.sourceId, this.onClick);
      if (map.getLayer(this.sourceId)) map.removeLayer(this.sourceId);
      if (map.getSource(this.sourceId)) map.removeSource(this.sourceId);
    } catch (error) {
      console.error("[mmj-nearby] 外せませんでした", error);
    }
    this.sourceId = null;
  }

  /** @param {any} map */
  #attach(map) {
    this.attachedMap = map;
    this.style.display = "none";
    this.stopWaiting = whenStyleReady(map, () => void this.#add(map));
  }

  /** @param {any} map */
  async #add(map) {
    const center = parseLngLat(this.getAttribute("center"));
    // **[0,0] へ置かない。**海の上に出ると、間違いだと気づきにくい
    if (!center) return void console.error(`[mmj-nearby] center を読めません: ${this.getAttribute("center")}`);
    const pmtiles = /** @type {any} */ (window).pmtiles;
    const tilesUrl = /** @type {any} */ (this.owner)?.getAttribute("tiles");
    if (!pmtiles || !tilesUrl) return void console.error("[mmj-nearby] 親の <mmj-map> の tiles と、pmtiles の読み込みが要ります");

    const lang = readLanguage(/** @type {any} */ (this.owner)?.getAttribute("lang"));
    let result;
    try {
      result = await findNearby({
        source: new pmtiles.PMTiles(new URL(tilesUrl, document.baseURI).href),
        center,
        radius: readPositive(this.getAttribute("radius"), DEFAULT_RADIUS),
        kinds: readKinds(this.getAttribute("kinds")),
        lang,
      });
    } catch (error) {
      // 握り潰さない。**地図は殺さない**
      return void console.error("[mmj-nearby]", /** @type {Error} */ (error).message);
    }
    if (this.attachedMap !== map) return; // 待っているあいだに外された

    const places = result.places.slice(0, readPositive(this.getAttribute("limit"), DEFAULT_LIMIT));
    this.#draw(map, places);
    // **`total` は絞る前の数。**郊外で店が少ないことを、頁が数で言えるように（ピンの数とは分ける）
    this.dispatchEvent(new CustomEvent("mmj-nearby", { detail: { ...result, places, total: result.places.length }, bubbles: true }));
  }

  /**
   * @param {any} map
   * @param {import("./nearby.js").Place[]} places
   */
  #draw(map, places) {
    const id = this.getAttribute("layer-id") || `mmj-nearby-${++serial}`;
    // 指定が無ければサイトのテーマカラー。**ここで色を作らない**
    const color = this.getAttribute("color") ?? /** @type {any} */ (this.owner)?.accent ?? "#888888";
    try {
      map.addSource(id, {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: places.map((place) => ({
            type: "Feature",
            properties: { name: place.name, kind: place.kind, distance: Math.round(place.distance) },
            geometry: { type: "Point", coordinates: place.lngLat },
          })),
        },
      });
      map.addLayer({
        id,
        type: "circle",
        source: id,
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 14, 4, 17, 7],
          "circle-color": color,
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 1.5,
        },
      });
      this.sourceId = id;
    } catch (error) {
      return void console.error("[mmj-nearby] 描けませんでした", error);
    }
    this.#listen(map, id);
  }

  /**
   * ピンを押したら名前を出す。**名前は文字として入れる**（タイルの中身を HTML として読まない）。
   * キーボードでは、地図の左下の一覧（Tab で届いたときだけ見える）から同じものを開く。
   * @param {any} map @param {string} id
   */
  #listen(map, id) {
    const maplibregl = /** @type {any} */ (window).maplibregl;
    if (!maplibregl?.Popup) return;
    this.onClick = (/** @type {any} */ event) => {
      const feature = event.features?.[0];
      if (feature) this.#open(map, feature, feature.geometry.coordinates);
    };
    map.on("click", id, this.onClick);
    map.on("mouseenter", id, () => (map.getCanvas().style.cursor = "pointer"));
    map.on("mouseleave", id, () => (map.getCanvas().style.cursor = ""));
    this.picker = mountPicker({
      noun: "店",
      colors: popupColorsFrom(this.owner),
      read: () =>
        pickEntries(map.queryRenderedFeatures({ layers: [id] }), {
          labelOf: (feature) => feature.properties?.name,
          center: map.getCenter().toArray(),
        }),
      onPick: (entry) => this.#open(map, entry.feature, entry.lngLat),
    });
    map.addControl(this.picker, PICK_CORNER);
  }

  /**
   * 店の名前を吹き出しで出す。押したときも、一覧から選んだときもここを通る。
   * @param {any} map @param {any} feature @param {[number, number]} lngLat
   * @returns {any} 開いた吹き出し。名前が無ければ null
   */
  #open(map, feature, lngLat) {
    const name = String(feature.properties?.name ?? "");
    if (name === "") return null; // 名前の無い店は、押しても何も出さない（空の吹き出しを出さない）
    const maplibregl = /** @type {any} */ (window).maplibregl;
    const body = document.createElement("div");
    body.textContent = name;
    this.popup?.remove();
    // **配色は地図から借りる。**借りないと、暗い地図の文字色（#d8dce1）が白い箱に乗って読めなかった（実測・2026-12-13）
    const className = ensurePopupContrast(popupColorsFrom(this.owner));
    this.popup = new maplibregl.Popup({ ...buildPopupOptions(className), offset: PIN_OFFSET }).setLngLat(lngLat).setDOMContent(body).addTo(map);
    closeOnEscape(this.popup);
    return this.popup;
  }
}
