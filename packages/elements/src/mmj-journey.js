/**
 * `<mmj-journey>` — 乗換案内のような行程を、地図と時刻の並びで見せる。
 *
 * ```html
 * <mmj-map tiles="./tiles/japan.pmtiles" style-url="./styles/modern-dark.json">
 *   <mmj-journey src="./journeys/osaka-kyoto.json" panel="#journey"></mmj-journey>
 * </mmj-map>
 * <section id="journey"></section>
 * ```
 *
 * **中身（時刻・番線・号車）は MMJ が持たない。**使う側が JSON で渡す（形は `journey.js` の頭）。
 * ここは「どう見せるか」だけ:
 *
 * - 地図に区間ごとの線を描く（**徒歩は点線、飛行機は弧**）。乗り換えの所に丸
 * - `panel` に渡した入れ物へ、時刻の並びを書く。区間を押すと地図がそこへ寄る
 * - 読めた行程は `mmj-journey` イベントで頁へ渡す（`panel` を使わず、頁が自分で並べてもよい）
 *
 * **並びの見た目は頁の CSS が決める**（クラス名だけ付ける）。
 */
import { readLanguage } from "./lang.js";
import { describeLeg, describeTotals, journeyBounds, journeyRows, journeyTotals, legPath, parseJourney } from "./journey.js";
import { whenStyleReady } from "./style-ready.js";

/** 地図の端から線までの余白（px） */
const FIT_PADDING = 48;
/** 区間へ寄るときの最大のズーム。駅の構内まで寄りすぎない */
const FIT_MAX_ZOOM = 15;
/** 付ける層の名前の後ろ半分。**外すときは逆順** */
const LAYERS = ["focus", "ride", "walk", "plane", "stops"];

let serial = 0;

export class MmjJourney extends HTMLElement {
  /** @type {(() => void) | null} */
  stopWaiting = null;

  /** @type {any} */
  attachedMap = null;

  /** @type {any} */
  owner = null;

  /** @type {string | null} */
  baseId = null;

  /** @type {import("./journey.js").Journey | null} */
  journey = null;

  connectedCallback() {
    const parent = this.closest("mmj-map");
    if (!parent) return void console.error("[mmj-journey] <mmj-map> の中に置いてください");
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
    this.#panel()?.replaceChildren();
    if (!map || this.baseId === null) return;
    // **付けた順の逆で外す。**layer を残したまま source を消すと地図が落ちる
    try {
      for (const suffix of LAYERS.toReversed()) {
        if (map.getLayer(`${this.baseId}-${suffix}`)) map.removeLayer(`${this.baseId}-${suffix}`);
      }
      for (const suffix of ["legs", "points"]) {
        if (map.getSource(`${this.baseId}-${suffix}`)) map.removeSource(`${this.baseId}-${suffix}`);
      }
    } catch (error) {
      console.error("[mmj-journey] 外せませんでした", error);
    }
    this.baseId = null;
  }

  /** @param {any} map */
  #attach(map) {
    this.attachedMap = map;
    this.style.display = "none";
    this.stopWaiting = whenStyleReady(map, () => void this.#load(map));
  }

  /** @param {any} map */
  async #load(map) {
    const src = this.getAttribute("src");
    if (!src) return void console.error("[mmj-journey] src（行程の JSON）が要ります");
    let raw;
    try {
      const response = await fetch(new URL(src, document.baseURI));
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      raw = await response.json();
    } catch (error) {
      // 握り潰さない。**地図は殺さない**
      return void console.error(`[mmj-journey] 行程を読めません: ${src}`, error);
    }
    if (this.attachedMap !== map) return; // 待っているあいだに外された
    const { journey, issues } = parseJourney(raw);
    for (const issue of issues) console.warn(`[mmj-journey] ${issue}`);
    this.journey = journey;
    if (journey.legs.length === 0) return;
    this.#draw(map, journey);
    this.#render(map, journey);
    this.#fit(map, journeyBounds(journey.legs));
    this.dispatchEvent(new CustomEvent("mmj-journey", { detail: { journey, issues }, bubbles: true }));
  }

  /** 線の色。**ここで色を作らない**（色の無い区間はサイトのテーマカラー） */
  #accent() {
    return this.getAttribute("color") ?? /** @type {any} */ (this.owner)?.accent ?? "#8fa9b8";
  }

  /**
   * @param {any} map
   * @param {import("./journey.js").Journey} journey
   */
  #draw(map, journey) {
    const id = this.getAttribute("layer-id") || `mmj-journey-${++serial}`;
    const accent = this.#accent();
    const legs = journey.legs.map((leg, index) => ({
      type: "Feature",
      properties: { index, mode: leg.mode, color: leg.color ?? accent },
      geometry: { type: "LineString", coordinates: legPath(leg) },
    }));
    const stops = [journey.legs[0]?.from, ...journey.legs.map((leg) => leg.to)].flatMap((stop) =>
      stop ? [{ type: "Feature", properties: { name: stop.name }, geometry: { type: "Point", coordinates: stop.lngLat } }] : [],
    );
    const round = { "line-cap": "round", "line-join": "round" };
    try {
      map.addSource(`${id}-legs`, { type: "geojson", data: { type: "FeatureCollection", features: legs } });
      map.addSource(`${id}-points`, { type: "geojson", data: { type: "FeatureCollection", features: stops } });
      // 押した区間の下に敷く太い帯。**最初は何も選ばない**
      map.addLayer({
        id: `${id}-focus`,
        type: "line",
        source: `${id}-legs`,
        filter: ["==", ["get", "index"], -1],
        layout: round,
        paint: { "line-color": ["get", "color"], "line-width": 14, "line-opacity": 0.35 },
      });
      map.addLayer({
        id: `${id}-ride`,
        type: "line",
        source: `${id}-legs`,
        filter: ["!", ["in", ["get", "mode"], ["literal", ["walk", "plane"]]]],
        layout: round,
        paint: { "line-color": ["get", "color"], "line-width": 5 },
      });
      // **歩きは点線。**乗り物の線と見分ける
      map.addLayer({
        id: `${id}-walk`,
        type: "line",
        source: `${id}-legs`,
        filter: ["==", ["get", "mode"], "walk"],
        layout: round,
        paint: { "line-color": ["get", "color"], "line-width": 3, "line-dasharray": [0.5, 2] },
      });
      // **飛行機は弧の破線。**実際の航路ではないことを、線の形で言う
      map.addLayer({
        id: `${id}-plane`,
        type: "line",
        source: `${id}-legs`,
        filter: ["==", ["get", "mode"], "plane"],
        paint: { "line-color": ["get", "color"], "line-width": 3, "line-dasharray": [3, 2] },
      });
      map.addLayer({
        id: `${id}-stops`,
        type: "circle",
        source: `${id}-points`,
        paint: { "circle-radius": 6, "circle-color": "#ffffff", "circle-stroke-color": accent, "circle-stroke-width": 3 },
      });
      this.baseId = id;
    } catch (error) {
      console.error("[mmj-journey] 描けませんでした", error);
    }
  }

  /** @returns {Element | null} */
  #panel() {
    const selector = this.getAttribute("panel");
    if (!selector) return null;
    try {
      return document.querySelector(selector);
    } catch {
      // セレクタとして読めない値。**黙らない**
      console.error(`[mmj-journey] panel を読めません: ${selector}`);
      return null;
    }
  }

  /**
   * 時刻の並びを書く。**文字は textContent だけで入れる**（渡された JSON を HTML として読まない）。
   * @param {any} map
   * @param {import("./journey.js").Journey} journey
   */
  #render(map, journey) {
    const panel = this.#panel();
    if (!panel) return;
    const lang = readLanguage(/** @type {any} */ (this.owner)?.getAttribute("lang"));
    const list = document.createElement("ol");
    list.className = "mmj-journey-steps";
    // **駅の行は、着いた時刻と次に出る時刻の両方を持つ**（`journeyRows` が乗り換えの駅を 1 行にまとめる）
    for (const row of journeyRows(journey.legs)) {
      if ("stop" in row) list.append(this.#stopRow(map, row.stop));
      else list.append(this.#legRow(map, /** @type {import("./journey.js").Leg} */ (journey.legs[row.leg]), row.leg, lang));
    }
    const head = document.createElement("div");
    head.className = "mmj-journey-head";
    if (journey.title) {
      const title = document.createElement("h2");
      title.textContent = journey.title;
      head.append(title);
    }
    const totals = document.createElement("p");
    totals.className = "mmj-journey-totals";
    totals.textContent = describeTotals(journeyTotals(journey.legs), lang);
    head.append(totals);
    panel.replaceChildren(head, list);
  }

  /**
   * @param {any} map
   * @param {import("./journey.js").StopRow} stop
   */
  #stopRow(map, stop) {
    const item = document.createElement("li");
    item.className = "mmj-journey-stop";
    const time = document.createElement("time");
    // 着いて、また出る駅は 2 行（上が着、下が発）。**片方だけならその時刻**
    time.textContent = [stop.arrive, stop.depart].filter(Boolean).join("\n");
    const go = document.createElement("button");
    go.type = "button";
    go.textContent = stop.name;
    go.addEventListener("click", () => map.flyTo({ center: stop.lngLat, zoom: Math.max(map.getZoom(), FIT_MAX_ZOOM) }));
    item.append(time, go);
    if (stop.platform) {
      const platform = document.createElement("span");
      platform.className = "mmj-journey-platform";
      platform.textContent = stop.platform;
      item.append(platform);
    }
    return item;
  }

  /**
   * @param {any} map
   * @param {import("./journey.js").Leg} leg
   * @param {number} index
   * @param {string | null} lang
   */
  #legRow(map, leg, index, lang) {
    const words = describeLeg(leg, lang);
    const item = document.createElement("li");
    item.className = `mmj-journey-leg mmj-journey-${leg.mode}`;
    item.style.setProperty("--mmj-journey-color", leg.color ?? this.#accent());
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-pressed", "false");
    const mode = document.createElement("span");
    mode.className = "mmj-journey-mode";
    mode.textContent = words.mode;
    const title = document.createElement("b");
    title.textContent = words.title === words.mode ? "" : words.title;
    const duration = document.createElement("span");
    duration.className = "mmj-journey-duration";
    duration.textContent = words.duration;
    button.append(mode, title, duration);
    item.append(button);
    for (const detail of words.details) {
      const line = document.createElement("p");
      line.textContent = detail;
      item.append(line);
    }
    button.addEventListener("click", () => this.#focus(map, leg, index, button));
    return item;
  }

  /**
   * 押した区間を太く敷き、地図をその区間へ寄せる。**もう一度押すと全体へ戻る。**
   * @param {any} map
   * @param {import("./journey.js").Leg} leg
   * @param {number} index
   * @param {HTMLButtonElement} button
   */
  #focus(map, leg, index, button) {
    const was = button.ariaPressed === "true";
    for (const other of this.#panel()?.querySelectorAll(".mmj-journey-leg button") ?? []) other.setAttribute("aria-pressed", "false");
    const layer = `${this.baseId}-focus`;
    if (was || !this.journey) {
      if (map.getLayer(layer)) map.setFilter(layer, ["==", ["get", "index"], -1]);
      if (this.journey) this.#fit(map, journeyBounds(this.journey.legs));
      return;
    }
    button.setAttribute("aria-pressed", "true");
    if (map.getLayer(layer)) map.setFilter(layer, ["==", ["get", "index"], index]);
    this.#fit(map, journeyBounds([leg]));
  }

  /**
   * @param {any} map
   * @param {[number, number, number, number]} bounds
   */
  #fit(map, [west, south, east, north]) {
    map.fitBounds(
      [
        [west, south],
        [east, north],
      ],
      { padding: FIT_PADDING, maxZoom: FIT_MAX_ZOOM, duration: 800 },
    );
  }
}
