/**
 * `<mmj-fill>` — 面を値で塗り分ける（浸水深・地盤・震度・土砂災害の区域）。
 *
 * ```html
 * <mmj-map tiles="./tiles/demo.pmtiles" style-url="./styles/modern-dark.json">
 *   <mmj-fill src="./data/flood.geojson" value-key="depth"
 *             steps="0.5:#cfe8ff,1:#8ec6ff,3:#3b82f6,5:#1e3a8a"
 *             legend="浸水深（m）"
 *             attribution="出典：○○市 洪水浸水想定区域図（○年○月時点）"></mmj-fill>
 * </mmj-map>
 * ```
 *
 * **色はこちらで作りません。**ハザードマップの配色は国や自治体が決めた
 * 意味のある色なので、**独自配色に置き換えると誤読を生みます**。
 *
 * **MMJ は判断しません。**「ここは危ない」とも「逃げろ」とも言わず、
 * 渡された値を渡された色で塗るところまでです。
 *
 * 組み立ての判断は `fill.js` にあります。ここは地図に付けて、凡例を出すだけ。
 */
import { buildFillSpec, fillColor, legendItems, parseSteps } from "./fill.js";
import { firstSymbolLayerId } from "./raster.js";
import { popupColorsFrom } from "./popup-dom.js";
import { whenStyleReady } from "./style-ready.js";

let serial = 0;

/**
 * 数として読めなければ undefined（**読めない値で既定を上書きしない**）
 * @param {string | null} value
 */
function readNumber(value) {
  if (typeof value !== "string" || value.trim() === "") return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/**
 * ぼかした範囲の濃さ（`fill-blur.js` の `blurRaster`）を、色を付けた PNG にする。
 *
 * **色は置き手が渡したもの**を、ブラウザに読ませて RGB にする（`#hex` も `rgb()` も
 * 色の名前も同じに扱える）。濃さは画素の透明度に入れ、全体の濃さは layer の
 * `raster-opacity` で掛ける。
 *
 * @param {{ width: number, height: number, alpha: Uint8ClampedArray, color: string }} raster
 */
function paintRaster(raster) {
  const canvas = document.createElement("canvas");
  canvas.width = raster.width;
  canvas.height = raster.height;
  const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
  context.fillStyle = raster.color;
  context.fillRect(0, 0, 1, 1);
  const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
  const image = context.createImageData(raster.width, raster.height);
  for (let i = 0; i < raster.alpha.length; i += 1) {
    image.data[i * 4] = /** @type {number} */ (red);
    image.data[i * 4 + 1] = /** @type {number} */ (green);
    image.data[i * 4 + 2] = /** @type {number} */ (blue);
    image.data[i * 4 + 3] = /** @type {number} */ (raster.alpha[i]);
  }
  context.putImageData(image, 0, 0);
  return canvas.toDataURL("image/png");
}

export class MmjFill extends HTMLElement {
  /** 地図とスタイルを待っているあいだの、待ちを外す口 @type {(() => void) | null} */
  stopWaiting = null;

  /** 層を付けた地図（外すときに使う） @type {any} */
  attachedMap = null;

  /** @type {any} */
  owner = null;

  /** @type {string | null} */
  sourceId = null;

  /** 付けた layer の id（**付けた順**。外すときは逆から） @type {string[]} */
  layerIds = [];

  /** ぼかした範囲の画像の source（`blur` のときだけ） @type {string | null} */
  rasterId = null;

  /** @type {HTMLElement | null} */
  legend = null;

  /** 凡例を載せた MapLibre の操作盤（外すときに使う） @type {{ onAdd: () => HTMLElement, onRemove: () => void } | null} */
  legendControl = null;

  /** 外す・組み直すたびに進める番号。古い読み込みを捨てるのに使う */
  generation = 0;

  /** **列を変えたら塗り直す。**年で動かす（`<mmj-timeline>`）ときは `value-key` が年ごとに変わる */
  static get observedAttributes() {
    return ["value-key"];
  }

  attributeChangedCallback() {
    const map = this.attachedMap;
    if (map === null || this.sourceId === null) return; // まだ付けていない。付けるときに今の値を読む
    // **名札は組み直す。**名札の点には、付けたときの列の値が写してあり、色を替えるだけでは古い年の数が残る
    if (this.hasAttribute("label-key") || this.hasAttribute("blur")) {
      this.stopWaiting?.();
      this.#remove(map);
      this.stopWaiting = whenStyleReady(map, () => this.#add(map));
      return;
    }
    let color;
    try {
      color = fillColor({
        color: this.getAttribute("color") ?? undefined,
        valueKey: this.getAttribute("value-key") ?? "",
        steps: parseSteps(this.getAttribute("steps")),
        exact: this.hasAttribute("exact"),
      });
    } catch (error) {
      // 握り潰さない。地図は殺さず、前の塗りのまま理由を残す
      return void console.error("[mmj-fill]", /** @type {Error} */ (error).message);
    }
    // **形は取り直さない。**同じ面の、読む列だけを替える（年ごとに形を取り直さない）
    // 縁の線は、色を渡されていなければ塗りと同じ色（同じ列を読む）なので、一緒に替える
    const sameOutline = (this.getAttribute("outline") ?? "x").trim() === "";
    for (const id of this.layerIds) {
      const type = map.getLayer(id)?.type;
      if (type === "fill") map.setPaintProperty(id, "fill-color", color);
      if (type === "line" && sameOutline) map.setPaintProperty(id, "line-color", color);
    }
  }

  connectedCallback() {
    const parent = this.closest("mmj-map");
    if (!parent) return void console.error("[mmj-fill] <mmj-map> の中に置いてください");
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
    // **付けた地図から外す。**親の地図は、外されると先に手を離す（`mmj-map.js` の disconnectedCallback）
    const map = this.attachedMap ?? /** @type {any} */ (this.owner)?.map;
    this.attachedMap = null;
    this.#remove(map);
  }

  /**
   * 付けた層と凡例を外す（外されたとき・組み直すとき）。
   * @param {any} map
   */
  #remove(map) {
    this.generation += 1; // 取っている途中の #add は、戻ってきても付けない
    if (this.legendControl !== null && map) map.removeControl(this.legendControl);
    this.legendControl = null;
    this.legend?.remove();
    this.legend = null;
    if (map === undefined || map === null || this.sourceId === null) return;
    // **付けた順の逆で外す。**layer を残したまま source を消すと地図が落ちる
    try {
      for (const id of this.layerIds.toReversed()) if (map.getLayer(id)) map.removeLayer(id);
      if (this.rasterId !== null && map.getSource(this.rasterId)) map.removeSource(this.rasterId);
      if (map.getSource(this.sourceId)) map.removeSource(this.sourceId);
    } catch (error) {
      console.error("[mmj-fill] 外せませんでした", error);
    }
    this.sourceId = null;
    this.rasterId = null;
    this.layerIds = [];
  }

  /**
   * **スタイルが出来るまで待つ。**`mmj-ready` はスタイル読み込みの前に出るので、
   * そのまま `addSource` すると `Style is not done loading.` で落ちる。
   * @param {any} map
   */
  #attach(map) {
    this.attachedMap = map;
    this.style.display = "none"; // 地図の上に出るもの。要素そのものは場所を取らない
    this.stopWaiting = whenStyleReady(map, () => this.#add(map));
  }

  /**
   * **ぼかしと名札には形そのものが要る。**`blur` か `label-key` があれば、
   * `src` をこちらで取ってから組む（無ければこれまでどおり URL を MapLibre に渡す）。
   * @param {any} map
   */
  async #add(map) {
    const generation = this.generation;
    const src = this.getAttribute("src") ?? "";
    const needsShapes = this.hasAttribute("blur") || this.hasAttribute("label-key");
    let data = /** @type {string | object} */ (src);
    if (needsShapes && src !== "") {
      try {
        const response = await fetch(src);
        if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
        data = await response.json();
      } catch (error) {
        // **推測した場所を描かない。**取れなければ何も描かず、理由を残す
        return void console.error(`[mmj-fill] 形を取れませんでした: ${src}`, error);
      }
      // 取っている間に置き手が外した・年を送って組み直しが始まったなら付けない（2 重に付く）
      if (!this.isConnected || generation !== this.generation) return;
    }

    const steps = parseSteps(this.getAttribute("steps"));
    let spec;
    try {
      spec = buildFillSpec({
        id: this.getAttribute("layer-id") || `mmj-fill-${++serial}`,
        src: data,
        valueKey: this.getAttribute("value-key") ?? "",
        steps,
        exact: this.hasAttribute("exact"),
        outline: this.getAttribute("outline") ?? undefined,
        color: this.getAttribute("color") ?? undefined,
        opacity: readNumber(this.getAttribute("opacity")),
        blur: readNumber(this.getAttribute("blur")),
        labelKey: this.getAttribute("label-key") ?? undefined,
        // **出典と時点は、地図の中に出す。**持ち出された先では配布元の頁は付いて来ない
        attribution: this.getAttribute("attribution") ?? undefined,
      });
    } catch (error) {
      // 握り潰さない（§8）。**地図は殺さない**——重ねるものが出ないだけにする
      return void console.error("[mmj-fill]", /** @type {Error} */ (error).message);
    }

    try {
      map.addSource(spec.sourceId, spec.source);
      this.sourceId = spec.sourceId;
      if (spec.raster !== undefined) {
        map.addSource(spec.raster.sourceId, {
          type: "image",
          url: paintRaster(spec.raster),
          coordinates: spec.raster.coordinates,
        });
        this.rasterId = spec.raster.sourceId;
      }
      // **塗りはラベルの下へ。**上へ置くと地名も駅名も読めなくなる。
      // **名札だけは上へ。**下に置くと地図の地名に押し負けて出ない
      // **名札の札の絵は、layer より先に置く。**無いと名札ごと出ない。札は全部の面で 1 枚を使い回す
      for (const badge of spec.images ?? []) {
        if (!map.hasImage(badge.id)) map.addImage(badge.id, badge.image, badge.options);
      }
      const below = this.getAttribute("before") ?? firstSymbolLayerId(map.getStyle());
      for (const layer of spec.layers) {
        const before = layer.type !== "symbol" && below && map.getLayer(below) ? below : undefined;
        map.addLayer(layer, before);
        this.layerIds.push(layer.id);
      }
    } catch (error) {
      return void console.error("[mmj-fill] 重ねられませんでした", error);
    }

    this.#showLegend(map, steps);
  }

  /**
   * 凡例を出す。**色だけ出しても、濃い青が何メートルかは誰にも分からない。**
   *
   * **`legend` を渡さなければ出しません。**単位も見出しも知らないまま
   * 数字だけ並べると、**読んだ人が意味を作ってしまう**。
   *
   * @param {any} map
   * @param {{ at: number, color: string }[]} steps
   */
  #showLegend(map, steps) {
    const title = this.getAttribute("legend");
    if (title === null || title.trim() === "") return;

    const items = legendItems(steps, {
      exact: this.hasAttribute("exact"),
      unit: this.getAttribute("unit") ?? undefined,
    });
    if (items.length === 0) return;

    const colors = popupColorsFrom(this.owner);
    const box = document.createElement("div");
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", `凡例 ${title}`);
    // **色は読み込んだスタイルから借りる**（baseline §11・ここで色を作らない）。
    // 左上に置く——MapLibre は右上に操作系、右下に帰属表示を置くので**空いているのは左上**。
    // **MapLibre の操作盤として載せる。**地図の上に絶対位置で置くと、同じ角のほかの操作盤
    // （経路の編集・スライドの札）と重なる。操作盤なら角の中で縦に積まれる
    box.className = "maplibregl-ctrl mmj-fill-legend";
    box.style.cssText =
      `background:${colors.background};color:${colors.text};` +
      `border:1px solid ${colors.border};border-radius:6px;` +
      "padding:6px 8px;font:12px/1.5 system-ui,-apple-system,'Segoe UI'," +
      "'Hiragino Sans','Noto Sans JP',sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.35);";

    const heading = document.createElement("div");
    heading.textContent = title;
    heading.style.cssText = "font-weight:600;margin-bottom:4px;";
    box.append(heading);

    for (const item of items) {
      const row = document.createElement("div");
      row.style.cssText = "display:flex;align-items:center;gap:6px;";
      const chip = document.createElement("span");
      // **凡例の色は、塗った色そのもの。**別の色を見せたら凡例の意味が無い
      chip.style.cssText =
        `display:inline-block;width:14px;height:14px;border-radius:3px;background:${item.color};` +
        `border:1px solid ${colors.border};flex:none;`;
      const label = document.createElement("span");
      label.textContent = item.label;
      row.append(chip, label);
      box.append(row);
    }

    this.legendControl = { onAdd: () => box, onRemove: () => box.remove() };
    map.addControl(this.legendControl, "top-left");
    this.legend = box;
  }
}
