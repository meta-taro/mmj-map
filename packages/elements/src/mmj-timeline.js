/**
 * `<mmj-timeline>` — 年ごとの数を、時間で動かして見せる。
 *
 * ```html
 * <mmj-map tiles="./tiles/world.pmtiles" style-url="./styles/modern-light.json">
 *   <mmj-fill src="./data/world/countries.geojson" value-key="co2_{time}"
 *             steps="0:#ffffb2,10:#fed976,50:#feb24c" legend="CO2 排出量（Mt）"></mmj-fill>
 *   <mmj-timeline from="1990" to="2023" format="{time} 年"></mmj-timeline>
 * </mmj-map>
 * ```
 *
 * 同じ `<mmj-map>` の中の部品で、**属性に `{time}` と書いた所**を、今の時点で置き換える
 * （上なら `value-key` が `co2_1990`、`co2_1991`… と変わり、塗り分けが年ごとに替わる）。
 * **`{time}` と書いていない属性には触らない。**
 * 書き換えた属性に部品が付いて来るかは部品しだい（`<mmj-fill>` は `value-key`、`<mmj-chart>` は `keys` など）。
 * 1 つの `<mmj-map>` に置くのは 1 本だけ（2 本あると同じ属性を取り合う）。
 *
 * - `from`・`to`・`step` … 並ぶ時点（`step` は無ければ 1）。`frames="1990,2000,2023"` で直接も書ける
 * - `value`    … 最初に見せる時点。無ければ**最後**（いちばん新しい数）
 * - `format`   … 地図に大きく出す文字。`{time}` を置き換える（無ければ時点そのまま）
 * - `interval` … 再生で 1 つ進む間（ms）。無ければ 1000
 * - `loop`     … 終わったら頭から流し直す
 * - `autoplay` … すぐ再生する（**動きを減らす設定の人には、しない**）
 * - `position` … 操作盤の場所（MapLibre の角の名前）。無ければ `bottom-left`
 *
 * 出来事: `mmj-time`（時点が変わった。`detail.time`・`detail.playing`）。
 * 頁から `play()`・`pause()`・`seek(時点)` で動かせる（スライドから年を指すときなど）。
 *
 * **数は MMJ が持たない。**どの列を読むかを替えるだけで、数そのものは置き手の GeoJSON にある。
 */
import { liftBottomLeft } from "./corner-lift.js";
import { fillTemplate, parseFrames, pickTemplates, stepFrame } from "./timeline.js";
import { createTimelinePanel } from "./timeline-dom.js";

/** 再生で 1 つ進む間（ms）の既定 */
const DEFAULT_INTERVAL = 1000;

/** これより短い間では回さない（数が読めないまま流れていく） */
const MIN_INTERVAL = 200;

const CORNERS = new Set(["top-left", "top-right", "bottom-left", "bottom-right"]);

/**
 * 部品ごとの、`{time}` の入った元の属性。**置き換えたあとの値からは元の型が戻らない**ので、最初に見たときに控える。
 * @type {WeakMap<Element, Map<string, string>>}
 */
const templates = new WeakMap();

export class MmjTimeline extends HTMLElement {
  /** @type {any} */
  owner = null;

  /** @type {any} */
  map = null;

  /** @type {string[]} */
  frames = [];

  /** 今の時点 */
  time = "";

  playing = false;

  /** @type {ReturnType<typeof setTimeout> | null} */
  timer = null;

  /** @type {ReturnType<typeof createTimelinePanel> | null} */
  panel = null;

  /** @type {(() => void) | null} */
  stopWaiting = null;

  /** 後から入る部品を見張るのをやめる口 @type {(() => void) | null} */
  stopWatching = null;

  connectedCallback() {
    const parent = this.closest("mmj-map");
    if (!parent) return void console.error("[mmj-timeline] <mmj-map> の中に置いてください");
    this.owner = parent;
    this.style.display = "none";

    this.frames = parseFrames({
      frames: this.getAttribute("frames"),
      from: this.getAttribute("from"),
      to: this.getAttribute("to"),
      step: this.getAttribute("step"),
    });
    if (this.frames.length === 0) {
      return void console.error("[mmj-timeline] 並ぶ時点を読めません（from・to か frames を書いてください）");
    }
    const wanted = this.getAttribute("value") ?? "";
    this.time = this.frames.includes(wanted) ? wanted : /** @type {string} */ (this.frames.at(-1));
    // **地図より先に置き換える。**隣の部品が `co2_{time}` のまま地図へ付くと、1 度何も塗られない
    this.#apply();
    // **後から入った部品にも当てる。**React・Vue は子を好きな順に入れ、頁が後から足すこともある
    const watcher = new MutationObserver(() => this.#apply());
    watcher.observe(parent, { childList: true, subtree: true });
    this.stopWatching = () => watcher.disconnect();

    const map = /** @type {any} */ (parent).map;
    if (map) return void this.#attach(map);
    const onReady = (/** @type {any} */ event) => this.#attach(event.detail.map);
    parent.addEventListener("mmj-ready", onReady, { once: true });
    this.stopWaiting = () => parent.removeEventListener("mmj-ready", onReady);
  }

  disconnectedCallback() {
    this.stopWaiting?.();
    this.stopWaiting = null;
    this.stopWatching?.();
    this.stopWatching = null;
    this.pause();
    if (this.panel && this.map) this.map.removeControl(this.panel.control);
    this.stopLifting?.();
    this.stopLifting = null;
    this.panel = null;
    this.map = null;
  }

  /** @param {any} map */
  #attach(map) {
    this.map = map;
    this.panel = createTimelinePanel({
      frames: this.frames,
      format: (time) => fillTemplate(this.getAttribute("format") ?? "{time}", time),
      onToggle: () => (this.playing ? this.pause() : this.play()),
      onStep: (direction) => {
        this.pause();
        this.seek(stepFrame(this.frames, this.time, direction, false));
      },
      onSeek: (index) => {
        this.pause();
        this.seek(this.frames[index] ?? this.time);
      },
    });
    const asked = this.getAttribute("position") ?? "";
    const corner = CORNERS.has(asked) ? asked : "bottom-left";
    map.addControl(this.panel.control, corner);
    this.panel.setTime(this.time);
    this.panel.setPlaying(this.playing); // 地図より先に play() を呼ばれていても、盤の釦を合わせる
    if (this.panelHidden) this.panel.element.style.display = "none";
    // 狭い画面で帰属表示が操作盤の釦を隠さないように、左下の角ごと浮かせる
    if (corner === "bottom-left") this.stopLifting = liftBottomLeft(map);
    const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (this.hasAttribute("autoplay") && !reduce) this.play();
  }

  /** 帰属表示の上へ浮かせ続けるのをやめる口 @type {(() => void) | null} */
  stopLifting = null;

  /** 同じ地図の部品の `{time}` を、今の時点で置き換える */
  #apply() {
    for (const element of this.owner.querySelectorAll("*")) {
      if (element === this || !element.localName.startsWith("mmj-")) continue;
      const known = templates.get(element) ?? new Map();
      // 置き手が後から型を書き直したら、そちらを新しい型にする
      for (const [name, value] of pickTemplates(element.attributes)) known.set(name, value);
      if (known.size === 0) continue;
      templates.set(element, known);
      for (const [name, template] of known) {
        const value = fillTemplate(template, this.time);
        if (element.getAttribute(name) !== value) element.setAttribute(name, value);
      }
    }
  }

  /**
   * 好きな時点へ飛ぶ。並びに無い時点は無視する。
   * @param {string} time
   */
  seek(time) {
    const wanted = String(time);
    if (!this.frames.includes(wanted)) return;
    this.time = wanted;
    this.#apply();
    this.panel?.setTime(wanted);
    this.dispatchEvent(new CustomEvent("mmj-time", { bubbles: true, detail: { time: wanted, playing: this.playing } }));
  }

  /** 再生する。終わりに居れば頭から */
  play() {
    if (this.playing || this.frames.length < 2) return;
    this.playing = true;
    if (this.time === this.frames.at(-1)) this.seek(/** @type {string} */ (this.frames[0]));
    this.panel?.setPlaying(true);
    this.#schedule();
  }

  /**
   * 操作盤を隠す・戻す。**狭い地図で `<mmj-slides>` が年の表示を引き受ける**ときに使う
   * （札と操作盤と凡例で、携帯の地図がほとんど覆われた）。年を置き換える働きは止めない。
   * @param {boolean} hidden
   */
  setPanelHidden(hidden) {
    this.panelHidden = hidden;
    // 止める釦が見えないまま流し続けない
    if (hidden) this.pause();
    if (this.panel) this.panel.element.style.display = hidden ? "none" : "";
  }

  /** 操作盤を隠しているか（地図より先に頼まれたときも覚えておく） */
  panelHidden = false;

  /** 止める */
  pause() {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    if (!this.playing) return;
    this.playing = false;
    this.panel?.setPlaying(false);
  }

  #schedule() {
    const asked = Number(this.getAttribute("interval"));
    const interval = Number.isFinite(asked) && asked > 0 ? Math.max(MIN_INTERVAL, asked) : DEFAULT_INTERVAL;
    this.timer = setTimeout(() => {
      if (!this.playing) return;
      const loop = this.hasAttribute("loop");
      this.seek(stepFrame(this.frames, this.time, 1, loop));
      // 輪にしないなら、最後の時点に着いたところで止める
      if (!loop && this.time === this.frames.at(-1)) return void this.pause();
      this.#schedule();
    }, interval);
  }
}
