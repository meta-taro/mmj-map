/**
 * `<mmj-slides>` — 地図を使ったスライド。送ると地図が動き、年が替わる。
 *
 * ```html
 * <mmj-map tiles="./tiles/world.pmtiles" style-url="./styles/modern-light.json" fullscreen>
 *   <mmj-fill src="./data/countries.geojson" value-key="co2_{time}" steps="…"></mmj-fill>
 *   <mmj-timeline from="1990" to="2023" format="{time} 年"></mmj-timeline>
 *   <mmj-slides>
 *     <mmj-slide center="100,30" zoom="1.5" time="1990" heading="1990 年の世界">説明文…</mmj-slide>
 *     <mmj-slide center="105,33" zoom="3" time="2023" heading="中国とインド">説明文…</mmj-slide>
 *   </mmj-slides>
 * </mmj-map>
 * ```
 *
 * 1 枚（`<mmj-slide>`）ごとに書けるもの:
 * - `center`（経度,緯度）・`zoom` … 送ったとき地図をそこへ動かす。書かなければ動かさない
 * - `time` … 同じ地図の `<mmj-timeline>` をその時点へ合わせる
 * - `heading` … 見出し。中の文字が説明文（空行で段落に分かれる。**文字として出し、HTML として読まない**）
 *
 * `<mmj-slides>` の属性: `position`（札の場所。無ければ、広い地図は右上・狭い地図は左下）、`value`（最初に出す何枚目か・1 から）。
 * 出来事: `mmj-slide`（`detail.index`・`detail.heading`）。頁から `next()`・`previous()`・`go(何枚目・0 から)`。
 *
 * **全画面で発表に使える。**`<mmj-map fullscreen>` で全画面にしているあいだは、
 * 札にいなくても矢印・PageUp/PageDown（発表用のリモコン）で送れる。
 */
import { liftBottomLeft } from "./corner-lift.js";
import { cameraFor, cardWidth, keyAction, readSlide, slidesCorner, stepSlide } from "./slides.js";
import { createSlidesPanel } from "./slides-dom.js";
import { fillTemplate } from "./timeline.js";

const CORNERS = new Set(["top-left", "top-right", "bottom-left", "bottom-right"]);

/**
 * @typedef {import("./slides.js").Slide & { text: string }} SlideWithText
 */

export class MmjSlides extends HTMLElement {
  /** @type {any} */
  owner = null;

  /** @type {any} */
  map = null;

  /** @type {SlideWithText[]} */
  slides = [];

  /** 今の何枚目（0 から） */
  index = 0;

  /** @type {ReturnType<typeof createSlidesPanel> | null} */
  panel = null;

  /** @type {(() => void) | null} */
  stopWaiting = null;

  /** @type {(() => void) | null} */
  stopLifting = null;

  /** @type {(() => void) | null} */
  stopKeys = null;

  /** 時間の操作盤を隠したのを戻す口 @type {(() => void) | null} */
  stopTakingOver = null;

  /** 時間の出来事を聞くのをやめる口 @type {(() => void) | null} */
  stopFollowing = null;

  connectedCallback() {
    const parent = this.closest("mmj-map");
    if (!parent) return void console.error("[mmj-slides] <mmj-map> の中に置いてください");
    this.owner = parent;
    // 中の <mmj-slide> は書き方の入れ物。文字は札に出すので、ここでは見せない
    this.style.display = "none";

    const map = /** @type {any} */ (parent).map;
    if (map) return void this.#attach(map);
    const onReady = (/** @type {any} */ event) => this.#attach(event.detail.map);
    parent.addEventListener("mmj-ready", onReady, { once: true });
    this.stopWaiting = () => parent.removeEventListener("mmj-ready", onReady);
  }

  disconnectedCallback() {
    this.stopWaiting?.();
    this.stopWaiting = null;
    this.stopKeys?.();
    this.stopKeys = null;
    // **札を外してから、浮かせるのをやめる。**逆だと、札の幅のまま測り直して操作盤が浮いたまま残る
    if (this.panel && this.map) this.map.removeControl(this.panel.control);
    this.stopLifting?.();
    this.stopLifting = null;
    this.stopTakingOver?.();
    this.stopTakingOver = null;
    this.stopFollowing?.();
    this.stopFollowing = null;
    this.panel = null;
    this.map = null;
  }

  /** 中の `<mmj-slide>` を読む */
  #read() {
    return [...this.querySelectorAll("mmj-slide")].map((element) =>
      Object.assign(
        readSlide({
          center: element.getAttribute("center"),
          zoom: element.getAttribute("zoom"),
          time: element.getAttribute("time"),
          heading: element.getAttribute("heading"),
        }),
        { text: element.textContent ?? "" },
      ),
    );
  }

  /** @param {any} map */
  #attach(map) {
    this.slides = this.#read();
    if (this.slides.length === 0) return void console.error("[mmj-slides] <mmj-slide> が 1 枚もありません");
    this.map = map;
    this.panel = createSlidesPanel({
      count: this.slides.length,
      onStep: (direction) => this.go(stepSlide(this.slides.length, this.index, direction)),
      onJump: (to) => this.go(to === "first" ? 0 : this.slides.length - 1),
    });
    const asked = this.getAttribute("position") ?? "";
    const corner = CORNERS.has(asked) ? asked : slidesCorner(map.getContainer().clientWidth);
    // **狭い地図では、年の表示を札が引き受ける。**札と時間の操作盤と凡例を全部出すと、
    // 携帯の地図がほとんど覆われた（390px で手元で実際に）。年は札の何枚目の横に出す
    const timeline = /** @type {any} */ (this.owner.querySelector("mmj-timeline"));
    if (corner === "bottom-left" && timeline) {
      timeline.setPanelHidden?.(true);
      this.stopTakingOver = () => timeline.setPanelHidden?.(false);
    }
    // 右の操作の列（拡大・全画面の釦）にかからない幅にする
    this.panel.setWidth(cardWidth(map.getContainer().clientWidth));
    map.addControl(this.panel.control, corner);
    if (corner === "bottom-left") this.stopLifting = liftBottomLeft(map);
    // 時間の操作盤を直接動かされても、札の年を合わせる
    const onTime = (/** @type {any} */ event) => this.panel?.setWhen(this.#when(event.detail.time));
    this.owner.addEventListener("mmj-time", onTime);
    this.stopFollowing = () => this.owner.removeEventListener("mmj-time", onTime);
    this.#listenWhileFullscreen(map);

    const first = Math.round(Number(this.getAttribute("value"))) - 1;
    // **最初の 1 枚は飛ばずに置く。**開いた途端に地図が飛び回ると、どこを見ているかが分からない
    this.#show(first >= 0 && first < this.slides.length ? first : 0, true);
  }

  /**
   * 全画面のあいだは、札にいなくても送れるようにする（発表用のリモコンは、押した先を選べない）。
   * 全画面でないときは頁のキーを奪わない。
   * @param {any} map
   */
  #listenWhileFullscreen(map) {
    const container = map.getContainer();
    const onKey = (/** @type {KeyboardEvent} */ event) => {
      // 全画面の API が無い所では、MapLibre は印の class を付けて画面いっぱいに広げる
      const fullscreen = document.fullscreenElement === container || container.classList.contains("maplibregl-pseudo-fullscreen");
      // 札が受けたキー（札が先に止める）と、地図が受けた矢印（MapLibre が地図を動かす）は譲る
      if (!fullscreen || event.defaultPrevented) return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      // 文字を打つ所・つまみ（矢印で動く）では、そちらを優先する。
      // **釦の上では Enter と空白だけを譲る。**全画面の釦を押した直後は、そこに居るまま
      // リモコンの PageDown が来る（釦ごと譲ると、発表の 1 枚目から送れない）
      const target = /** @type {HTMLElement | null} */ (event.target instanceof HTMLElement ? event.target : null);
      if (target && (target.matches("input, textarea, select") || target.isContentEditable)) return;
      if (target?.matches("button") && (event.key === " " || event.key === "Enter")) return;
      const action = keyAction(event.key);
      if (action === null) return;
      event.preventDefault();
      if ("step" in action) this.go(stepSlide(this.slides.length, this.index, action.step));
      else this.go(action.to === "first" ? 0 : this.slides.length - 1);
    };
    document.addEventListener("keydown", onKey);
    this.stopKeys = () => document.removeEventListener("keydown", onKey);
  }

  /**
   * 何枚目かへ行く（0 から）。範囲の外は無視する。
   * @param {number} index
   */
  go(index) {
    if (!Number.isInteger(index) || index < 0 || index >= this.slides.length || index === this.index) return;
    this.#show(index, false);
  }

  next() {
    this.go(stepSlide(this.slides.length, this.index, 1));
  }

  previous() {
    this.go(stepSlide(this.slides.length, this.index, -1));
  }

  /**
   * 年の表示（`<mmj-timeline>` の `format` で）。時間の部品が無ければ空
   * @param {string} time
   */
  #when(time) {
    const timeline = this.owner?.querySelector("mmj-timeline");
    if (!timeline || time === "") return "";
    return fillTemplate(timeline.getAttribute("format") ?? "{time}", time);
  }

  /**
   * @param {number} index
   * @param {boolean} instant
   */
  #show(index, instant) {
    const slide = this.slides[index];
    if (!slide || !this.map) return;
    this.index = index;

    const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const camera = cameraFor(slide, reduce || instant);
    if (camera !== null) {
      const { duration, ...view } = camera;
      if (duration === 0) this.map.jumpTo(view);
      else this.map.flyTo({ ...view, duration });
    }

    const timeline = /** @type {any} */ (this.owner.querySelector("mmj-timeline"));
    if (slide.time !== undefined) {
      // スライドが年を決めるあいだは、再生を止める（止めないと、次の年へ勝手に進む）
      timeline?.pause?.();
      timeline?.seek?.(slide.time);
    }
    // 今の年を札にも出す（操作盤を隠した狭い地図でも、どの年の数かが読める）
    this.panel?.show(index, slide, this.#when(typeof timeline?.time === "string" ? timeline.time : ""));
    this.dispatchEvent(new CustomEvent("mmj-slide", { bubbles: true, detail: { index, heading: slide.heading } }));
  }
}
