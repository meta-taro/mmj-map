/**
 * `<mmj-floor>` — 施設の中の道順。立体の案内図の上に、入口からお店までの道を引く。
 *
 * ```html
 * <mmj-floor src="./floor/456.routes.json" from="station" to="cafe"></mmj-floor>
 * ```
 *
 * **図と道の網は、施設の側が渡す**（[zumen](https://github.com/meta-taro/zumen) で描いて書き出せる）。
 * 網は JSON（`floor-route.js` に形を書いた）、図は SVG などの画像で、網と同じ単位の座標を持つ。
 * MMJ が持つのは、道を選んで線を引く見せ方だけ（お店がいくつあっても、図と網は施設に 1 つで済む）。
 *
 * 属性:
 * - `src` … 道の網（JSON）。図の名前が網に書いてあれば、網の置き場所から読む
 * - `image`・`image-dark` … 図を網とは別に渡すとき（明るい版・暗い版）
 * - `from`・`to` … 出発（入口）と行き先（お店）の点の id。無ければ、網の最初の入口とお店
 * - `step-free` … 段差なし（階段とエスカレーターを通らない）。画面の印でも切り替えられる
 * - `theme` … `light` か `dark`。無ければ端末の設定（暗い表示）に合わせる
 *
 * 出来事: `mmj-floor-route`（`detail.from`・`detail.to`・`detail.stepFree`・`detail.found`）。道を引き直すたびに出す。
 *
 * **手で広げられる。**2 本指で広げる・`Ctrl`＋ホイール・＋－の釦・キーボード（矢印で動かし、＋－で広げ、0 で戻す）。
 * 元の大きさのあいだは、指で引いても頁が流れる（図が頁の送りを奪わない）。
 */
import { NEAREST_EXIT, findFloorPath, floorSteps, readFloor } from "./floor-route.js";
import {
  EXIT_NOTICE,
  choiceList,
  fitRoute,
  floorChoices,
  floorImageUrl,
  panBy,
  routeArrows,
  routeLine,
  routeTitle,
  zoomAt,
  MAX_SCALE,
  SEARCH_FROM,
} from "./floor-view.js";
import { ARROW_PX, buildFloor, drawRoute, fillChoices, renderSteps } from "./floor-dom.js";

/** ＋－の釦とキーで、1 回に何倍にするか */
const ZOOM_STEP = 1.5;
/** 矢印キー 1 回で動かす量（px） */
const PAN_STEP = 48;
/**
 * 枠がこれより狭いと、道を引き直すたびに道のまわりへ寄せる（px）。
 * **窓ではなく枠の幅で決める**（広い頁の片隅に小さく置かれることもある）
 */
const NARROW_PX = 600;

/**
 * 属性の URL を頁の場所から解く。**書き間違いで部品ごと止めない**（図が出ないだけにする）。
 *
 * @param {string} value
 * @returns {string | null}
 */
function resolveUrl(value) {
  try {
    return new URL(value, document.baseURI).href;
  } catch {
    console.error("[mmj-floor] URL を読めません", value);
    return null;
  }
}

/**
 * 点の見せる名前（名前が無ければ id）
 * @param {import("./floor-route.js").FloorPoint | null} point
 */
function nameOf(point) {
  return point ? point.name || point.id : "";
}

/**
 * 探す欄に打たれた文字。**欄を出していなければ空**（少ない施設で、前に打った文字が残って絞らないように）
 * @param {HTMLInputElement} search
 */
function query(search) {
  return search.hidden ? "" : search.value;
}

export class MmjFloor extends HTMLElement {
  static get observedAttributes() {
    return ["src", "from", "to", "step-free", "theme", "image", "image-dark"];
  }

  /** @type {import("./floor-route.js").Floor | null} */
  floor = null;

  /** @type {import("./floor-dom.js").FloorParts | null} */
  parts = null;

  /** 網の URL（解いたもの） */
  source = "";

  /** @type {import("./floor-view.js").View} */
  view = { scale: 1, x: 0, y: 0 };

  /** @type {AbortController | null} */
  loading = null;

  /** @type {(() => void) | null} */
  stopListening = null;

  /** 最後に引いた道（出発・行き先・段差なし）。変わったときだけ映し方を決め直す */
  drawn = "";

  /**
   * いま選ばれている出発と行き先と、その候補。**道はここから引く**（箱の値からは引かない）。
   * 探す欄で絞っているあいだは、箱が件数の行を選んだ形になるが、引いた道はそのまま残す。
   *
   * @type {{ from: import("./floor-route.js").FloorPoint | null, to: import("./floor-route.js").FloorPoint | null, starts: import("./floor-route.js").FloorPoint[], goals: import("./floor-route.js").FloorPoint[] }}
   */
  choice = { from: null, to: null, starts: [], goals: [] };

  /**
   * 映し方を部品が決めたままか（人がまだ広げも動かしもしていないか）。
   * そのあいだは、枠の幅が変わるたびに決め直す（携帯を横にした・頁の読み込み中に幅が変わった）
   */
  auto = true;

  /** 指・マウスの今の位置（2 本指で広げるため） @type {Map<number, { x: number, y: number }>} */
  pointers = new Map();

  connectedCallback() {
    void this.#load();
  }

  disconnectedCallback() {
    this.loading?.abort();
    this.loading = null;
    this.stopListening?.();
    this.stopListening = null;
    this.pointers.clear();
  }

  /**
   * @param {string} name
   * @param {string | null} before
   * @param {string | null} after
   */
  attributeChangedCallback(name, before, after) {
    if (before === after || !this.isConnected) return;
    if (name === "src") return void this.#load();
    this.#render();
  }

  async #load() {
    this.loading?.abort();
    const asked = this.getAttribute("src");
    if (!asked) return void console.error("[mmj-floor] src（道の網の JSON）を書いてください");
    const loading = new AbortController();
    this.loading = loading;
    try {
      this.source = new URL(asked, document.baseURI).href;
      const response = await fetch(this.source, { signal: loading.signal });
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      const floor = readFloor(await response.json());
      if (loading.signal.aborted) return;
      if (!floor) throw new Error("道の網の形が違います（version 1 の JSON を渡してください）");
      this.floor = floor;
      this.#build(floor);
    } catch (error) {
      if (loading.signal.aborted) return;
      console.error("[mmj-floor] 道の網を読めませんでした", asked, error);
      // **前の図の聞き耳を残さない。**残すと、消えた図に向けて道を引き直し、出来事まで出す
      this.stopListening?.();
      this.stopListening = null;
      this.floor = null;
      this.parts = null;
      this.textContent = "案内図を読めませんでした。";
    }
  }

  /** @param {import("./floor-route.js").Floor} floor */
  #build(floor) {
    this.stopListening?.();
    const parts = buildFloor(this, floor.viewBox);
    this.parts = parts;
    this.view = { scale: 1, x: 0, y: 0 };
    this.drawn = "";
    this.pointers.clear();
    parts.frame.style.aspectRatio = `${floor.viewBox[2]} / ${floor.viewBox[3]}`;

    const stops = [
      this.#listen(parts.from, "change", () => this.setAttribute("from", parts.from.value)),
      this.#listen(parts.to, "change", () => this.setAttribute("to", parts.to.value)),
      this.#listen(parts.fromSearch, "input", () => this.#fillChoices()),
      this.#listen(parts.toSearch, "input", () => this.#fillChoices()),
      this.#listen(parts.stepFree, "change", () => this.toggleAttribute("step-free", parts.stepFree.checked)),
      this.#listen(parts.zoomIn, "click", () => this.#zoomCenter(ZOOM_STEP)),
      this.#listen(parts.zoomOut, "click", () => this.#zoomCenter(1 / ZOOM_STEP)),
      this.#listen(parts.reset, "click", () => this.#moveBy({ scale: 1, x: 0, y: 0 })),
      this.#listen(parts.frame, "keydown", (event) => this.#onKey(/** @type {KeyboardEvent} */ (event))),
      this.#listen(parts.frame, "wheel", (event) => this.#onWheel(/** @type {WheelEvent} */ (event)), { passive: false }),
      this.#listen(parts.frame, "dblclick", (event) => this.#zoomPointer(/** @type {MouseEvent} */ (event), ZOOM_STEP)),
      this.#listen(parts.frame, "pointerdown", (event) => this.#onPointerDown(/** @type {PointerEvent} */ (event))),
      this.#listen(parts.frame, "pointermove", (event) => this.#onPointerMove(/** @type {PointerEvent} */ (event))),
      this.#listen(parts.frame, "pointerup", (event) => this.pointers.delete(/** @type {PointerEvent} */ (event).pointerId)),
      this.#listen(parts.frame, "pointercancel", (event) => this.pointers.delete(/** @type {PointerEvent} */ (event).pointerId)),
      // **2 本指のときだけ、ブラウザに頁を動かさせない。**元の大きさでは 1 本指で頁が流れるよう
      // `touch-action` は頁送りを許しているので、そのままだと 2 本指で広げても頁の送りに取られる
      this.#listen(parts.frame, "touchmove", (event) => {
        if (/** @type {TouchEvent} */ (event).touches.length >= 2) event.preventDefault();
      }, { passive: false }),
    ];
    const media = matchMedia("(prefers-color-scheme: dark)");
    stops.push(this.#listen(media, "change", () => this.#render()));
    // 枠の幅が変わると、番号と矢印の大きさ（図の単位）が変わる
    const resize = new ResizeObserver(() => {
      if (this.auto) this.drawn = "";
      this.#frame();
      this.#draw();
    });
    resize.observe(parts.frame);
    stops.push(() => resize.disconnect());
    this.stopListening = () => stops.forEach((stop) => stop());
    // 釦の押せる・押せないを、元の大きさに合わせておく
    this.#setView(this.view);
    this.#render();
  }

  /**
   * @param {EventTarget} target
   * @param {string} type
   * @param {(event: Event) => void} handler
   * @param {AddEventListenerOptions} [options]
   */
  #listen(target, type, handler, options) {
    target.addEventListener(type, handler, options);
    return () => target.removeEventListener(type, handler, options);
  }

  #dark() {
    const theme = this.getAttribute("theme");
    if (theme === "dark" || theme === "light") return theme === "dark";
    return matchMedia("(prefers-color-scheme: dark)").matches;
  }

  /** 選択肢・図・線・手順を、今の属性で描き直す */
  #render() {
    const { floor, parts } = this;
    if (!floor || !parts) return;
    const dark = this.#dark();
    this.dataset["theme"] = dark ? "dark" : "light";
    const asked = this.getAttribute(dark ? "image-dark" : "image") ?? this.getAttribute("image");
    const image = asked ? resolveUrl(asked) : floorImageUrl(floor, this.source, dark);
    if (image && parts.image.src !== image) parts.image.src = image;
    if (!image) console.error("[mmj-floor] 図がありません。網の image か、image 属性で渡してください");

    const { starts, goals } = floorChoices(floor);
    const from = starts.find((point) => point.id === this.getAttribute("from")) ?? starts[0] ?? null;
    const to = goals.find((point) => point.id === this.getAttribute("to")) ?? goals[0] ?? null;
    const stepFree = this.hasAttribute("step-free");
    this.choice = { from, to, starts, goals };
    parts.fromSearch.hidden = starts.length <= SEARCH_FROM;
    parts.toSearch.hidden = goals.length <= SEARCH_FROM;
    this.#fillChoices();
    parts.stepFree.checked = stepFree;
    this.#frame();
    this.#draw();
    this.dispatchEvent(
      new CustomEvent("mmj-floor-route", {
        bubbles: true,
        detail: { from: from?.id ?? null, to: to?.id ?? null, stepFree, found: this.#path() !== null },
      }),
    );
  }

  /** 出発と行き先の箱を、探す欄の文字で絞って入れ直す（道は引き直さない） */
  #fillChoices() {
    const { parts, choice } = this;
    if (!parts) return;
    const fromId = choice.from?.id ?? "";
    const toId = choice.to?.id ?? "";
    fillChoices(parts.from, choiceList(choice.starts, query(parts.fromSearch), fromId), fromId);
    fillChoices(parts.to, choiceList(choice.goals, query(parts.toSearch), toId), toId);
  }

  /**
   * 道が変わったら映し方を決め直す。**狭い枠では道のまわりへ寄せ、広い枠では施設全体を見せる。**
   * 配色を変えただけ（道は同じ）なら、人が広げた映し方をそのまま残す。
   */
  #frame() {
    const { floor, parts } = this;
    if (!floor || !parts) return;
    const key = `${this.choice.from?.id ?? ""}|${this.choice.to?.id ?? ""}|${parts.stepFree.checked}`;
    if (key === this.drawn) return;
    this.drawn = key;
    const path = this.#path();
    const box = this.#box();
    const narrow = box.width > 0 && box.width < NARROW_PX;
    this.#setView(narrow && path ? fitRoute(path, box, floor.viewBox) : { scale: 1, x: 0, y: 0 });
    this.auto = true;
  }

  /** 今の選択で選んだ道。選べなければ null */
  #path() {
    const { floor, parts } = this;
    const { from, to } = this.choice;
    if (!floor || !parts || !from || !to) return null;
    return findFloorPath(floor, from.id, to.id, { stepFree: parts.stepFree.checked });
  }

  /** 線と手順を描く（広げたとき・枠の幅が変わったときも、番号の大きさを合わせて描き直す） */
  #draw() {
    const { floor, parts } = this;
    if (!floor || !parts) return;
    const path = this.#path();
    const stepFree = parts.stepFree.checked;
    const toExit = this.choice.to?.id === NEAREST_EXIT;
    // 近い非常口へ向かうときは、どの非常口に着くかを名前で添える
    const goalName = toExit && path ? `${nameOf(this.choice.to)}（${nameOf(path.at(-1) ?? null)}）` : nameOf(this.choice.to);
    const label = routeTitle(nameOf(this.choice.from), goalName, stepFree);
    parts.notice.hidden = !toExit;
    if (toExit && parts.notice.textContent !== EXIT_NOTICE) parts.notice.textContent = EXIT_NOTICE;
    // 図の 1 単位が、画面で何 px か。隠れていて幅が 0 のときは 1 とみなす（出たときに描き直す）
    const unit = ((parts.frame.clientWidth || floor.viewBox[2]) * this.view.scale) / floor.viewBox[2];
    const steps = path ? floorSteps(floor, path, { stepFree }) : [];
    const goal = path?.at(-1) ?? null;
    drawRoute(parts.overlay, {
      line: path ? routeLine(path) : "",
      arrows: path ? routeArrows(path, ARROW_PX / unit) : [],
      steps,
      goal,
      label: path ? label : `${label}は見つかりません`,
      unit,
    });
    const title = path ? label : `${label}は見つかりません。${stepFree ? "段差なしの道がありません。" : ""}出発か行き先を変えてください。`;
    // **同じ文は書き直さない。**読み上げの欄なので、広げるたびに書き直すと同じ道順を何度も読み上げる
    if (parts.title.textContent !== title) parts.title.textContent = title;
    renderSteps(parts.steps, steps);
  }

  /**
   * 人が広げた・動かした。**ここから先は、枠の幅が変わっても映し方を勝手に戻さない**
   * @param {import("./floor-view.js").View} view
   */
  #moveBy(view) {
    this.auto = false;
    this.#setView(view);
  }

  /** @param {import("./floor-view.js").View} view */
  #setView(view) {
    const parts = this.parts;
    if (!parts) return;
    const changedScale = view.scale !== this.view.scale;
    this.view = view;
    parts.stage.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.scale})`;
    parts.frame.toggleAttribute("data-zoomed", view.scale > 1);
    // `disabled` にしない。押した釦が押せなくなると、キーボードの焦点が頁の頭へ飛ぶ。
    // 押しても倍率は上限・下限で止まるので、押せたままで害はない
    parts.zoomIn.setAttribute("aria-disabled", String(view.scale >= MAX_SCALE));
    parts.zoomOut.setAttribute("aria-disabled", String(view.scale <= 1));
    parts.reset.setAttribute("aria-disabled", String(view.scale <= 1));
    // 動かしただけなら描き直さない（番号の大きさは倍率でしか変わらない）
    if (changedScale) this.#draw();
  }

  #box() {
    const frame = /** @type {HTMLElement} */ (this.parts?.frame);
    return { width: frame.clientWidth, height: frame.clientHeight };
  }

  /** @param {number} factor */
  #zoomCenter(factor) {
    const box = this.#box();
    this.#moveBy(zoomAt(this.view, factor, { x: box.width / 2, y: box.height / 2 }, box));
  }

  /**
   * @param {MouseEvent} event
   * @param {number} factor
   */
  #zoomPointer(event, factor) {
    if (event.target instanceof HTMLButtonElement) return;
    const frame = this.parts?.frame;
    if (!frame) return;
    const rect = frame.getBoundingClientRect();
    this.#moveBy(zoomAt(this.view, factor, { x: event.clientX - rect.left, y: event.clientY - rect.top }, this.#box()));
  }

  /** @param {WheelEvent} event */
  #onWheel(event) {
    // **ホイールだけでは広げない**（頁を送るつもりのホイールを、図が奪わない）。
    // Ctrl＋ホイールと、タッチパッドで 2 本指を広げる動き（ブラウザが Ctrl 付きで送る）だけ
    if (!event.ctrlKey) return;
    event.preventDefault();
    this.#zoomPointer(event, Math.exp(-event.deltaY * 0.01));
  }

  /** @param {KeyboardEvent} event */
  #onKey(event) {
    if (event.target !== this.parts?.frame || event.altKey || event.ctrlKey || event.metaKey) return;
    const box = this.#box();
    /** @type {Record<string, () => import("./floor-view.js").View>} */
    const actions = {
      ArrowLeft: () => panBy(this.view, PAN_STEP, 0, box),
      ArrowRight: () => panBy(this.view, -PAN_STEP, 0, box),
      ArrowUp: () => panBy(this.view, 0, PAN_STEP, box),
      ArrowDown: () => panBy(this.view, 0, -PAN_STEP, box),
      "+": () => zoomAt(this.view, ZOOM_STEP, { x: box.width / 2, y: box.height / 2 }, box),
      "=": () => zoomAt(this.view, ZOOM_STEP, { x: box.width / 2, y: box.height / 2 }, box),
      "-": () => zoomAt(this.view, 1 / ZOOM_STEP, { x: box.width / 2, y: box.height / 2 }, box),
      0: () => ({ scale: 1, x: 0, y: 0 }),
    };
    const action = actions[event.key];
    if (!action) return;
    // 元の大きさで矢印を押したときは、頁の送りに譲る（動かす先が無い）
    if (event.key.startsWith("Arrow") && this.view.scale <= 1) return;
    event.preventDefault();
    this.#moveBy(action());
  }

  /** @param {PointerEvent} event */
  #onPointerDown(event) {
    if (event.target instanceof HTMLButtonElement) return;
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    this.parts?.frame.setPointerCapture?.(event.pointerId);
  }

  /** @param {PointerEvent} event */
  #onPointerMove(event) {
    const last = this.pointers.get(event.pointerId);
    if (!last) return;
    const now = { x: event.clientX, y: event.clientY };
    const others = [...this.pointers].filter(([id]) => id !== event.pointerId).map(([, at]) => at);
    this.pointers.set(event.pointerId, now);
    const box = this.#box();
    const other = others[0];
    if (other === undefined) {
      if (this.view.scale > 1) this.#moveBy(panBy(this.view, now.x - last.x, now.y - last.y, box));
      return;
    }
    // 2 本指：指のあいだの長さの比で広げ、真ん中を動かさない
    const before = Math.hypot(last.x - other.x, last.y - other.y);
    const after = Math.hypot(now.x - other.x, now.y - other.y);
    const frame = this.parts?.frame;
    if (before < 1 || !frame) return;
    const rect = frame.getBoundingClientRect();
    const middle = { x: (last.x + other.x) / 2 - rect.left, y: (last.y + other.y) / 2 - rect.top };
    // 広げてから、指の真ん中が動いた分（動いた指の半分）だけ図を動かす（2 本指で引いても動く）
    const zoomed = zoomAt(this.view, after / before, middle, box);
    this.#moveBy(panBy(zoomed, (now.x - last.x) / 2, (now.y - last.y) / 2, box));
  }
}
