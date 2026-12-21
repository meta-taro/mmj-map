/**
 * `<mmj-route>` — 渡された経路を描き、曲がる地点に吹き出しを置く。
 *
 * ```html
 * <mmj-map tiles="..." style-url="...">
 *   <mmj-route src="/data/route.geojson" fit></mmj-route>
 * </mmj-map>
 * ```
 *
 * **経路を計算しない。**計算には道路グラフとルーティングエンジンが要り、
 * それは D-003（地図サーバーを立てない）の外側。**作るのは外（API でも AI でも）。**
 * ここがやるのは次のことだけ。
 *   1. 線を縁取り付きで描く
 *   2. `instruction` を持つ点に、押すと開く吹き出しを置く（**写真も載る**）
 *   3. `fit` があれば経路ぜんぶが入るところまで寄せる
 *   4. 外れるときに、足したものを片付ける
 *
 * **線しか無くても、歩く人に要るものを出せる**（属性を書いたときだけ・0.9.0）。
 * 判断は全部 `walk.js`（純粋関数）にある。
 *   - `steps`     … 線の折れ角から「左へ（その先 120m）」を置く
 *   - `landmarks` … その角のそばの店（ベース地図にもう入っているもの）を案内に入れる
 *   - `ends`      … 出発と到着に名札を出す（名前は線の `from` / `to`）
 *   - `summary`   … 「徒歩 5 分・400m」を地図の隅に出す（`walk-speed` で 1 分の距離を変えられる）
 *   - `arrows`    … 線の上に進む向きの矢印を並べる（0.21.0）
 *   - `numbers`   … 角の案内に、歩く順の番号（1, 2, 3）を付ける（0.21.0）
 *   - `offset`    … 線を進む向きの右へずらす幅（px・負で左）。**書かなくても、同じ道を逆向きに
 *                   戻る線は自動でずらす**（行きと帰りが 2 本に分かれる・0.21.0）。判断は `route-marks.js`
 *   - `locate`    … 「現在地で案内」の釦を出す。押すと現在地を線の上へ寄せて描き、
 *                   「次の角まで ◯m」とその角の写真を出す（判断は `follow.js`・画面は `route-locate-dom.js`）。
 *                   **位置はどこにも送らない。**埋め込みでは iframe に `allow="geolocation"` が要る
 *
 * **後から足せる。**案内の点だけ増やした GeoJSON を渡せば、そのぶんだけ増える。
 */
import { buildPopupOptions } from "./attrs.js";
import { buildPopupContent } from "./popup.js";
import { ensurePopupContrast, popupColorsFrom, renderPopup } from "./popup-dom.js";
import { pinPath } from "./pin.js";
import { keepPopupInside } from "./popup-fit.js";
import { ROUTE_DEFAULTS, buildRouteSpec, dodgeTag, extractSteps, fitSides, routeBounds, stepPinSpec } from "./route.js";
import { formatWalk, routeEnds, turnSteps, walkSummary } from "./walk.js";
import { routeCorners, routeTrack } from "./follow.js";
import { createLocator } from "./route-locate-dom.js";
import { arrowImage, inkOn, numberStops, retraces, sideOffset } from "./route-marks.js";
import { whenStyleReady } from "./style-ready.js";

/**
 * 出発・到着の名札と、いまのずらし方。
 * @typedef {{ marker: any, element: HTMLElement, tail: HTMLElement, stemLine: HTMLElement, tip: HTMLElement, edge: string, dx: number, stem: number, below: boolean }} EndTag
 */

/** 同じページに複数置ける。source 名が衝突すると後勝ちで消えるため、番号で分ける */
let serial = 0;

/** 寄せたときに端が画面の縁へ貼り付かないよう、少し余白を取る */
const FIT_PADDING = 48;

/** 名札（出発・到着）が地点の上に立つ高さ（px）。札 1 段 ＋ 尖り ＋ 隅の部品 1 段ぶん */
const END_TAG_ROOM = 48;

/** 名札と地図の縁の隙間（px）。吹き出しを縁から離す幅（`popup-fit.js`）と同じ */
const TAG_EDGE = 8;

/** 名札とピンの隙間（px） */
const TAG_PIN_GAP = 4;

/** 横へずらしても、尖りを名札の角丸の中へ入れない（px） */
const TAG_TAIL_INSET = 16;

/** 描画が来ない（裏のタブ）ときに、名札のよけを走らせるまでの時間（ms） */
const DODGE_FALLBACK_MS = 100;

/** 名札の箱の下端から、尖りの先までの高さ（px）。隙間 1 ＋ 尖り 7。**この高さだけ名札を浮かせて、尖りの先を地点に合わせる** */
const TAG_TAIL = 8;

/** 地図の部品を置ける隅 */
const CORNERS = new Set(["top-left", "top-right", "bottom-left", "bottom-right"]);

/** 目印のためにタイルの読み込みを待つ上限（ms）。過ぎたら、読めている店だけで案内を出す */
const LANDMARK_WAIT_MS = 3000;

export class MmjRoute extends HTMLElement {
  /** 地図とスタイルを待っているあいだの、待ちを外す口 @type {(() => void) | null} */
  stopWaiting = null;

  /** @type {any} */
  map = null;
  /** @type {{ sourceId: string, source: any, layers: any[] } | null} */
  spec = null;
  /** @type {any[]} 曲がる地点に置いた目印 */
  markers = [];
  /** @type {any} 「徒歩 5 分・400m」の札（地図の隅の部品） */
  summaryControl = null;
  /** @type {EndTag[]} 出発・到着の名札 */
  endTags = [];
  /** @type {(() => void) | null} 地図が止まるたびに名札をピンからよける（外すときに外す） */
  dodgeEnds = null;
  /** @type {{ control: any, remove: () => void } | null} 「現在地で案内」（`locate` のときだけ） */
  locator = null;
  /** @type {string | null} 矢印の画像の名前（`arrows` のときだけ。外すときに地図から消す） */
  arrowId = null;

  /**
   * 親の `<mmj-map>`。**connectedCallback で捕まえておく。**
   * 0.14.0 までは、親が描画時に子を DOM から外したので、
   * **あとから `closest` を呼ぶと null になった**。
   * @type {any}
   */
  owner = null;

  connectedCallback() {
    const parent = this.closest("mmj-map");
    if (!parent) return void console.error("[mmj-route] <mmj-map> の中に置いてください");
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
    if (this.map && this.dodgeEnds) this.map.off("moveend", this.dodgeEnds);
    this.dodgeEnds = null;
    this.endTags = [];
    if (this.locator) {
      this.locator.remove();
      this.map?.removeControl(this.locator.control);
    }
    this.locator = null;
    for (const marker of this.markers) marker.remove();
    this.markers = [];
    if (this.map && this.summaryControl) this.map.removeControl(this.summaryControl);
    this.summaryControl = null;
    if (this.map && this.spec) {
      for (const layer of this.spec.layers) {
        if (this.map.getLayer(layer.id)) this.map.removeLayer(layer.id);
      }
      if (this.map.getSource(this.spec.sourceId)) this.map.removeSource(this.spec.sourceId);
    }
    if (this.map && this.arrowId && this.map.hasImage(this.arrowId)) this.map.removeImage(this.arrowId);
    this.arrowId = null;
    this.map = null;
    this.spec = null;
  }

  /** @param {any} map */
  #attach(map) {
    this.map = map;
    // **スタイルが読み終わる前に addSource すると落ちる。**mmj-ready は Map を作った直後に出る
    this.stopWaiting = whenStyleReady(map, () => void this.#add(map));
  }

  /** @param {any} map */
  async #add(map) {
    const src = this.getAttribute("src");
    if (!src) return void console.error("[mmj-route] src に経路の GeoJSON の URL が要ります");

    try {
      const response = await fetch(src);
      if (!response.ok) throw new Error(`経路を取得できません: ${src} -> HTTP ${response.status}`);
      const data = await response.json();
      // **待っている間に外されていたら、何も足さない。**外したときの片付けはもう済んでいて、
      // ここで足したものは誰も消さない（2026-11-13 のレビュー）
      if (this.map !== map) return;

      // 色は置く側が決める。無ければ地図のテーマカラー、それも無ければ route.js の既定
      const accent = this.owner?.accent;
      const theme = this.owner?.theme;

      const id = this.getAttribute("layer-id") || `mmj-route-${++serial}`;
      const color = this.getAttribute("color") ?? accent ?? ROUTE_DEFAULTS.color;
      const width = readWidth(this.getAttribute("width")) ?? ROUTE_DEFAULTS.width;
      // **同じ道を逆向きに戻る線は、書かなくてもずらす。**重なって 1 本に見えると、
      // 行って戻ったことが地図から消える（導入先の指摘・2026-12-21）
      const offset = sideOffset({ attribute: this.getAttribute("offset"), width, retraced: retraces(data) });
      if (this.hasAttribute("arrows")) this.#addArrowImage(map, `${id}-arrow`, color, width);

      this.spec = buildRouteSpec({
        id,
        data,
        color,
        // 縁取りは地図の地色。**明るい地図でも暗い地図でも、線が地に沈まない側**
        casingColor: this.getAttribute("casing-color") ?? theme?.background ?? undefined,
        width,
        offset,
        arrowImage: this.arrowId ?? undefined,
      });

      map.addSource(this.spec.sourceId, this.spec.source);
      for (const layer of this.spec.layers) map.addLayer(layer);

      const key = this.getAttribute("step-key") ?? ROUTE_DEFAULTS.stepKey;
      const written = extractSteps(data, key);
      // **番号を振るなら、自動の案内が揃ってから一緒に置く。**別々に置くと、歩く順に並ばない
      const numbered = this.hasAttribute("numbers");
      if (!numbered) this.#placeSteps(map, written, accent);

      this.#fit(map, data, []);

      const walk = walkSummary(data, readWidth(this.getAttribute("walk-speed")));
      // **線が読めなければ出さない。**作った「徒歩 1 分・10m」を見せない
      if (this.hasAttribute("summary") && walk.meters > 0) this.#showSummary(map, walk);
      const autoSteps = this.hasAttribute("steps") ? await this.#autoSteps(map, data, key) : [];
      if (this.map !== map) return; // 目印を待つ間に外された（上と同じ理由）
      if (numbered) {
        // 同じ角に 2 度来たら 1 つの丸に「1・2」。吹き出しには両方の案内を番号つきで並べる
        const stops = numberStops(routeTrack(data), written, autoSteps).map((stop) => ({
          lngLat: stop.lngLat,
          image: stop.image,
          text: stop.texts.length === 1 ? (stop.texts[0] ?? "") : stop.texts.map((text, i) => `${stop.numbers[i]}. ${text}`).join(" ／ "),
          label: stop.numbers.join("・"),
        }));
        this.#placeSteps(map, stops, accent, true);
      } else {
        this.#placeSteps(map, autoSteps, accent);
      }
      // **案内の数は、両端の札を置く前に数える。**札まで数えると「案内 3 件」に化ける。
      // 番号を振ったときは丸の数ではなく案内の数（同じ角の「1・3」は 2 件）
      const steps = numbered ? written.length + autoSteps.length : this.markers.length;
      if (this.hasAttribute("ends")) {
        const tags = this.#placeEnds(map, data, accent, walk);
        // **名札の幅が分かってから寄せ直す。**札は地点の真上に左右へ広がるので、
        // 左右の余白が足りないと名札が地図の縁で切れた（導入先の報告・2026-11-25）。
        // 空けるのは**はみ出す側だけ**（`fitSides` の頭に理由）
        this.#fit(
          map,
          data,
          tags.map((tag) => ({ lng: tag.lng, half: tag.element.getBoundingClientRect().width / 2 })),
        );
        // **寄せたあとで、ピンに隠れていないかを見る。**拡大・縮小でピンとの距離が変わるので、地図が止まるたびに見直す
        // ピンの箱は画面から読むので、MapLibre がピンを動かし終えた次の描画で読む。
        // 裏のタブでは描画が来ないので、時間でも 1 回だけ走らせる
        this.dodgeEnds = () => {
          let done = false;
          const run = () => {
            if (done) return;
            done = true;
            this.#dodgeEnds(map);
          };
          requestAnimationFrame(run);
          setTimeout(run, DODGE_FALLBACK_MS);
        };
        this.dodgeEnds();
        map.on("moveend", this.dodgeEnds);
      }

      if (this.hasAttribute("locate")) this.#addLocator(map, data, key, autoSteps);

      this.style.display = "none"; // 経路は地図の上に出る。要素そのものは場所を取らない
      // **目印の数も返す。**0 件でも案内は出るので、数を見ないと効いていないことに気づけない
      const detail = {
        steps,
        landmarks: autoSteps.filter((step) => step.landmark !== null).length,
        meters: walk.meters,
        minutes: walk.minutes,
      };
      this.dispatchEvent(new CustomEvent("mmj-route-ready", { bubbles: true, detail }));
    } catch (error) {
      // 握り潰さない（§8）。ここで黙ると、経路が出ない理由が画面にもログにも残らない
      console.error("[mmj-route]", error);
    }
  }

  /**
   * 線の折れから案内を作る。`landmarks` があれば、角のそばの店の名前を入れる。
   *
   * **目印はベース地図から拾う（データを持たない）。**拾えるのは読み込み済みのタイルだけなので、
   * 寄せたあと地図が落ち着く（`idle`）のを待ってから読む。待たないと、目印がほとんど空になる。
   *
   * @param {any} map @param {any} data @param {string} key
   */
  async #autoSteps(map, data, key) {
    if (!this.hasAttribute("landmarks")) return turnSteps(data, { stepKey: key });
    // **待つのは決まった時間まで。**裏のタブでは描画が止まり、`idle` が来ない。
    // 来ないまま待つと、案内も名札も出ず、`mmj-route-ready` も飛ばない。
    // 時間が来たら、そのとき読めている店だけで案内を出す（目印が無くても案内は出る）
    await new Promise((resolve) => {
      if (map.loaded() && !map.isMoving()) return void resolve(undefined);
      const done = () => {
        clearTimeout(timer);
        map.off("idle", done);
        resolve(undefined);
      };
      const timer = setTimeout(done, LANDMARK_WAIT_MS);
      map.once("idle", done);
    });
    return turnSteps(data, { stepKey: key, landmarks: basemapLandmarks(map, this.getAttribute("landmarks")) });
  }

  /**
   * 出発と到着に名札を出す。**押さなくても名前が見える**（「A2 出口」は探すための手がかり）。
   * 色は吹き出しと同じ求め方で、地図の配色から借りる（新しい色を作らない）。
   *
   * @param {any} map @param {any} data @param {string | null | undefined} accent
   * @param {{ meters: number, minutes: number }} walk
   * @returns {{ element: HTMLElement, lng: number }[]} 置いた名札と経度（幅を測って寄せ直すため）
   */
  #placeEnds(map, data, accent, walk) {
    const ends = routeEnds(data);
    if (ends === null) return [];
    const maplibregl = /** @type {any} */ (window).maplibregl;
    const colors = popupColorsFrom(this.owner);
    const edge = this.getAttribute("color") ?? accent ?? ROUTE_DEFAULTS.color;
    const places = [
      { ...ends.start, role: "出発", detail: "" },
      { ...ends.end, role: "到着", detail: walk.meters > 0 ? formatWalk(walk) : "" },
    ];
    /** @type {{ element: HTMLElement, lng: number }[]} */
    const tags = [];
    for (const place of places) {
      const { tag, tail, stemLine, tip } = endTag(place.label, place.role, place.detail, colors, edge);
      const marker = new maplibregl.Marker({ element: tag, anchor: "bottom", offset: [0, -TAG_TAIL] }).setLngLat(place.lngLat).addTo(map);
      // **名札は案内のピンより奥に置く。**狭い画面で到着の札が写真のピンに被り、写真が隠れた（2026-11-25）。
      // 重なりは DOM の順で決まるので、地図の絵（canvas）のすぐ後ろへ差し込む。
      // `z-index` で上げ下げしない——ピンを上げると、開いた吹き出しまでピンの下に潜った
      const canvas = map.getCanvas();
      canvas.parentElement?.insertBefore(tag, canvas.nextSibling);
      this.markers.push(marker);
      this.endTags.push({ marker, element: tag, tail, stemLine, tip, edge, dx: 0, stem: 0, below: false });
      tags.push({ element: tag, lng: place.lngLat[0] });
    }
    return tags;
  }

  /**
   * 名札をピンからよける（判断は `dodgeTag`）。**ピンは、この経路のものに限らず地図の上の全部**
   * （導入先が置いた店のピンも、名札の字を隠す）。
   *
   * @param {any} map
   */
  #dodgeEnds(map) {
    if (this.map !== map) return;
    const container = map.getContainer();
    const origin = container.getBoundingClientRect();
    const local = (/** @type {DOMRect} */ rect) => ({
      left: rect.left - origin.left,
      top: rect.top - origin.top,
      right: rect.right - origin.left,
      bottom: rect.bottom - origin.top,
    });
    // 避けるのはピンと、地図の隅の部品（「徒歩 12 分」・拡大の釦・帰属表示）
    const pins = [...container.querySelectorAll(".maplibregl-marker:not(.mmj-route-end), .maplibregl-ctrl")]
      .map((pin) => pin.getBoundingClientRect())
      .filter((rect) => rect.width > 0 && rect.height > 0)
      .map(local);
    for (const end of this.endTags) {
      // **ずらす前の箱は、地点から求める**（画面の箱を読むと、前回ずらしたぶんを戻す計算が要り、
      // MapLibre がまだ動かし終えていない位置を読んだときに狂う）
      const point = map.project(end.marker.getLngLat());
      const half = end.element.offsetWidth / 2;
      const height = end.element.offsetHeight;
      const bottom = point.y - TAG_TAIL;
      const tag = { left: point.x - half, right: point.x + half, top: bottom - height, bottom };
      const { dx, stem, below } = dodgeTag({
        tag,
        pins,
        width: container.clientWidth,
        height: container.clientHeight,
        edge: TAG_EDGE,
        gap: TAG_PIN_GAP,
        tailInset: TAG_TAIL_INSET,
        tail: TAG_TAIL,
      });
      if (dx === end.dx && stem === end.stem && below === end.below) continue;
      end.dx = dx;
      end.stem = stem;
      end.below = below;
      // 印は下端を地点に合わせて置いている（`anchor: "bottom"`）。下へ返すときは、名札の高さと尖りのぶん下げる
      end.marker.setOffset([dx, below ? TAG_TAIL + height + stem : -TAG_TAIL - stem]);
      pointTail(end, dx, stem, below);
    }
  }

  /**
   * 経路ぜんぶが入るところまで寄せる（`fit` のときだけ）。
   * **範囲が読めないときは動かさない。**[0,0] へ寄せるとアフリカ沖へ飛ぶ。
   * **名札を出すなら、上を札の高さぶん空ける。**札は地点の上に立つので、
   * 同じ余白だと出発の札が地図の縁と隅の部品に潜る（2026-11-13・手元で撮って見つけた）。
   *
   * @param {any} map @param {any} data
   * @param {readonly { lng: number, half: number }[]} tags 名札の経度と幅の半分（px）。名札を置く前は空
   */
  #fit(map, data, tags) {
    if (!this.hasAttribute("fit")) return;
    const bounds = routeBounds(data);
    if (bounds === null) return;
    const top = this.hasAttribute("ends") ? FIT_PADDING + END_TAG_ROOM : FIT_PADDING;
    const [[west], [east]] = bounds;
    const { left, right } = fitSides({ width: map.getContainer().clientWidth, base: FIT_PADDING, edge: TAG_EDGE, west, east, tags });
    map.fitBounds(bounds, { padding: { top, bottom: FIT_PADDING, left, right }, duration: 0 });
  }

  /**
   * 「現在地で案内」を地図の隅に置く。**角の案内は、書いたものを先に渡す**
   * （同じ角に自動の案内が並んだとき、書いたほうと写真を残す）。
   *
   * @param {any} map @param {any} data @param {string} key
   * @param {{ lngLat: [number, number], text: string, image: string | null }[]} autoSteps
   */
  #addLocator(map, data, key, autoSteps) {
    const track = routeTrack(data);
    if (track === null) return void console.error("[mmj-route] locate: 線が読めないので、現在地を寄せる先がありません");
    // 線の形から作った角は、両端の近くでも角（`routeCorners` の頭に理由）
    const corners = routeCorners(track, [...extractSteps(data, key), ...autoSteps.map((step) => ({ ...step, kind: /** @type {const} */ ("corner") }))]);
    this.locator = createLocator({
      map,
      id: this.spec?.sourceId ?? `mmj-route-${++serial}`,
      track,
      corners,
      color: this.getAttribute("color") ?? this.owner?.accent ?? ROUTE_DEFAULTS.color,
      // **この頁の中にだけ知らせる。**導入先が自分の画面に出したいとき用（外へは送らない）
      onState: (detail) => this.dispatchEvent(new CustomEvent("mmj-route-locate", { bubbles: true, detail })),
    });
    // **読めない隅は既定へ。**MapLibre に知らない名前を渡すと、釦がどこにも出ない
    const corner = this.getAttribute("locate") ?? "";
    map.addControl(this.locator.control, CORNERS.has(corner) ? corner : "bottom-left");
  }

  /**
   * 矢印の画像を地図へ足す。**画面の密度ぶん細かく描く**（荒い画像を引き伸ばすと、
   * 携帯の画面で矢印の縁がにじむ）。色は線の上で読める側（`inkOn`）、縁は線の色。
   *
   * @param {any} map @param {string} id @param {string} color 線の色 @param {number} width 線の太さ
   */
  #addArrowImage(map, id, color, width) {
    const pixelRatio = Math.max(1, Math.ceil(globalThis.devicePixelRatio || 1));
    // 縁取りの太さより一回り大きく。**線の色の縁で、暗い縁取りの上でも形が切れない**
    const image = arrowImage({ size: width + ROUTE_DEFAULTS.casingExtra + 6, color: inkOn(color), rim: color, pixelRatio });
    if (!map.hasImage(id)) map.addImage(id, image, { pixelRatio });
    this.arrowId = id;
  }

  /**
   * 「徒歩 5 分・400m」を地図の隅に出す。**地図の部品（control）として置く**ので、
   * 帰属表示や縮尺と同じく配色に合わせて塗られ、ほかの部品と重ならない。
   *
   * @param {any} map @param {{ meters: number, minutes: number }} walk
   */
  #showSummary(map, walk) {
    const box = document.createElement("div");
    box.className = "maplibregl-ctrl maplibregl-ctrl-group mmj-route-summary";
    box.textContent = formatWalk(walk);
    box.setAttribute("role", "status");
    Object.assign(box.style, { padding: "4px 10px", fontSize: "13px", fontWeight: "600", lineHeight: "1.6" });
    this.summaryControl = { onAdd: () => box, onRemove: () => box.remove() };
    map.addControl(this.summaryControl, this.getAttribute("summary") || "top-left");
  }

  /**
   * 曲がる地点に吹き出しを置く。
   * @param {any} map
   * @param {{ lngLat: [number, number], text: string, image: string | null, label?: string }[]} steps
   * @param {string | null | undefined} accent
   * @param {boolean} [numbered] 丸に歩く順の番号（`label`）を出す（`numbers` のときだけ）
   */
  #placeSteps(map, steps, accent, numbered = false) {
    const maplibregl = /** @type {any} */ (window).maplibregl;
    const className = ensurePopupContrast(popupColorsFrom(this.owner));
    const color = this.getAttribute("step-color") ?? accent ?? undefined;

    for (const step of steps) {
      const spec = stepPinSpec(step, color ?? ROUTE_DEFAULTS.color);
      const number = numbered ? step.label : undefined;
      // **写真を持つ点だけ、自前の丸にする。**持たない点は既定のピンのまま
      // （見た目が違うこと自体が「ここに写真がある」の合図になる）
      // **尖りの先が座標。**`anchor: "bottom"` で箱の下端を地点へ合わせる
      // **番号を振るときは、番号の丸。**写真の点は、写真のピンの肩に番号を載せる
      const options = number !== undefined
        ? (spec.kind === "photo"
          ? { element: withBadge(photoPin(spec, step.text), number, spec.color, step.text), anchor: "bottom" }
          : { element: numberPin(number, spec.color, step.text) })
        : spec.kind === "photo"
          ? { element: photoPin(spec, step.text), anchor: "bottom" }
          : (color ? { color } : {});
      const marker = new maplibregl.Marker(options).setLngLat(step.lngLat);
      // **写真も文字も DOM で組む。**`setHTML` は使わない（popup.js の頭に理由）
      const content = buildPopupContent({ text: step.text, image: step.image });
      const body = renderPopup(content);
      const popup = new maplibregl.Popup(buildPopupOptions(className)).setDOMContent(body);
      // **開いたら、地図の見えている所へ収める。**写真はあとから読まれて箱が伸びるので、
      // 読み終えたときにもう一度収める。携帯で下のほうのピンを押すと、吹き出しが下の縁で切れた（2026-11-25）
      popup.on("open", () => keepPopupInside(map, popup));
      for (const image of body.querySelectorAll("img")) {
        image.addEventListener("load", () => {
          if (popup.isOpen()) keepPopupInside(map, popup);
        });
      }
      marker.setPopup(popup);
      marker.addTo(map);
      this.markers.push(marker);
    }
  }
}

/**
 * 太さを読む。読めなければ既定に任せる（`undefined` を返す）。
 * @param {string | null} value
 */
function readWidth(value) {
  if (typeof value !== "string") return undefined;
  const parsed = Number(value.trim());
  if (!Number.isFinite(parsed) || parsed <= 0) return undefined;
  return parsed;
}

const SVG_NS = "http://www.w3.org/2000/svg";

/** 番号の丸の直径（px）。**指で押せる大きさの下限に近い**（押すと吹き出しが開く） */
const NUMBER_PIN = 24;

/** 写真のピンの肩に載せる番号の丸の直径（px） */
const NUMBER_BADGE = 18;

/**
 * 番号の丸を組む。**中身は数字だけ**（「1」、同じ角に 2 度来たら「1・3」）。
 * 丸の色は案内の色、数字はその上で読める側。**数字が増えたら丸を横へ伸ばす**（字を切らない）。
 *
 * @param {string} number @param {string} color 丸の色 @param {string} text 読み上げ用（その角の案内文）
 */
function numberPin(number, color, text) {
  const pin = numberCircle(number, color, NUMBER_PIN, 13);
  pin.setAttribute("role", "img");
  pin.setAttribute("aria-label", text === "" ? `${number} 番目の角` : `${number}. ${text}`);
  pin.style.cursor = "pointer";
  return pin;
}

/**
 * 写真のピンの右肩に番号を載せる。
 *
 * @param {SVGSVGElement} photo @param {string} number @param {string} color @param {string} text
 */
function withBadge(photo, number, color, text) {
  const box = document.createElement("div");
  box.style.position = "relative";
  box.setAttribute("role", "img");
  box.setAttribute("aria-label", text === "" ? `${number} 番目の角（写真あり）` : `${number}. ${text}（写真あり）`);
  // 中の写真のピンは読み上げない（同じことを 2 回言わない）
  photo.setAttribute("aria-hidden", "true");
  const badge = numberCircle(number, color, NUMBER_BADGE, 11);
  Object.assign(badge.style, { position: "absolute", top: `-${NUMBER_BADGE / 3}px`, right: `-${NUMBER_BADGE / 2}px` });
  box.append(photo, badge);
  return box;
}

/**
 * 番号の丸の本体。縁は線の縁取りと同じ色——**線の上に置いても溶けない**。
 *
 * @param {string} number @param {string} color @param {number} size @param {number} fontSize
 */
function numberCircle(number, color, size, fontSize) {
  const circle = document.createElement("div");
  circle.className = "mmj-route-number";
  circle.textContent = number;
  Object.assign(circle.style, {
    minWidth: `${size}px`,
    height: `${size}px`,
    padding: "0 5px",
    boxSizing: "border-box",
    borderRadius: `${size / 2}px`,
    background: color,
    color: inkOn(color),
    border: `2px solid ${ROUTE_DEFAULTS.casingColor}`,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: `${fontSize}px`,
    fontWeight: "700",
    lineHeight: "1",
    fontVariantNumeric: "tabular-nums",
    boxShadow: "0 1px 3px rgba(0,0,0,.35)",
  });
  return circle;
}

/** 丸く切るための `clipPath` の id。**同じ頁に何本経路があっても衝突しない** */
let clipSeq = 0;

/**
 * 写真を丸に入れたピンを組む。**`setHTML` は使わない**（`popup.js` の頭に理由）。
 *
 * **canvas を通さない。**画素を読み戻す必要が無いので、
 * **別オリジンの写真でも CORS の設定が要らない**（`<img src>` と同じ扱い）。
 *
 * **`preserveAspectRatio="xMidYMid slice"` で中央を切る。**縦長でも横長でも
 * 丸が欠けない。`slice` が無いと余白が出て、**丸の中に四角が浮く**。
 *
 * @param {{
 *   href: string | null, radius: number,
 *   body: number, tail: number,
 *   width: number, height: number, color: string, casing: string,
 * }} spec
 * @param {string} label 読み上げ用（その点の案内文）
 * @returns {SVGSVGElement}
 */
function photoPin(spec, label) {
  const { width, height, radius, color, casing } = spec;
  const center = width / 2;
  const clipId = `mmj-route-pin-${(clipSeq += 1)}`;

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("role", "img");
  // **読み上げに「写真あり」まで伝える。**丸の中身は目で見た人にしか分からない
  svg.setAttribute("aria-label", label === "" ? "写真のある地点" : `${label}（写真あり）`);
  svg.style.display = "block";
  svg.style.cursor = "pointer";

  const clip = document.createElementNS(SVG_NS, "clipPath");
  clip.setAttribute("id", clipId);
  clip.append(circleAt(center, radius));
  const defs = document.createElementNS(SVG_NS, "defs");
  defs.append(clip);

  const image = document.createElementNS(SVG_NS, "image");
  // **URL は確かめ済みのものだけが来る**（`route.js` の `stepPinSpec`）
  image.setAttribute("href", spec.href ?? "");
  image.setAttribute("x", String(center - radius));
  image.setAttribute("y", String(center - radius));
  image.setAttribute("width", String(radius * 2));
  image.setAttribute("height", String(radius * 2));
  image.setAttribute("preserveAspectRatio", "xMidYMid slice");
  image.setAttribute("clip-path", `url(#${clipId})`);

  // **縁は線の色と揃える。**地図の上では、縁が無いと写真が背景へ溶ける
  // **本体は、丸と先が繋がった 1 本の形（雫形）。**
  // 丸と三角を別々に置くと継ぎ目ができて、**「丸に針が刺さっている」**ように見える
  // （2026-10-09・「ちょと鋭利すぎてこわいので、かわいらしいピンがいい」）。
  //
  // 塗りは `color`。写真の丸より**本体のほうが大きい**ので、差がそのまま輪になる。
  // 縁取りは `casing`——経路の線と同じ色なので、**線の上でも溶けない**。
  const shape = document.createElementNS(SVG_NS, "path");
  // **形は `pin.js` が持つ。**お店の点（canvas）でも同じ文字列を使う
  shape.setAttribute("d", pinPath(spec));
  shape.setAttribute("fill", color);
  shape.setAttribute("stroke", casing);
  shape.setAttribute("stroke-width", "1.5");
  shape.setAttribute("stroke-linejoin", "round");

  svg.append(defs, shape, image);
  return svg;
}

/**
 * ベース地図の `pois` から、目印の候補を読む。**データは持たず、タイルにあるものを借りる。**
 *
 * source 名は既定で `basemap`（`styles/*.json` の名前）。自前のスタイルなら `landmarks="名前"`。
 * **読めないときは空で返し、理由をログに残す**（目印が出ないだけで、案内そのものは出す）。
 *
 * @param {any} map @param {string | null} sourceName
 * @returns {{ name: string, kind: string, lngLat: [number, number] }[]}
 */
function basemapLandmarks(map, sourceName) {
  const source = sourceName && sourceName.trim() !== "" ? sourceName.trim() : "basemap";
  if (!map.getSource(source)) {
    console.warn(`[mmj-route] 目印を読む source「${source}」がありません（landmarks="source 名" で指定できます）`);
    return [];
  }
  return map
    .querySourceFeatures(source, { sourceLayer: "pois" })
    .filter((/** @type {any} */ f) => f?.geometry?.type === "Point")
    .map((/** @type {any} */ f) => ({
      // **地図に出ている名前と同じものを使う**（`label-poi` は name:ja → name の順）
      name: String(f.properties?.["name:ja"] ?? f.properties?.name ?? ""),
      kind: String(f.properties?.kind ?? ""),
      lngLat: /** @type {[number, number]} */ ([f.geometry.coordinates[0], f.geometry.coordinates[1]]),
    }));
}

/**
 * 出発・到着の名札。**下端の尖りがその地点**（`anchor: "bottom"`）。
 *
 * @param {string} label 「A2 出口」「ホテル月」
 * @param {string} role 「出発」「到着」（読み上げ用）
 * @param {string} detail 到着の札に添える「徒歩 5 分・400m」（無ければ空）
 * @param {{ background: string, text: string, border: string }} colors 吹き出しと同じ配色
 * @param {string} edge 縁の色（経路の線と同じ）
 * @returns {{ tag: HTMLElement, tail: HTMLElement, stemLine: HTMLElement, tip: HTMLElement }}
 */
function endTag(label, role, detail, colors, edge) {
  const tag = document.createElement("div");
  tag.className = "mmj-route-end";
  tag.setAttribute("role", "img");
  tag.setAttribute("aria-label", detail ? `${role}：${label}（${detail}）` : `${role}：${label}`);
  Object.assign(tag.style, {
    background: colors.background,
    color: colors.text,
    border: `2px solid ${edge}`,
    borderRadius: "999px",
    padding: "2px 10px",
    fontSize: "12px",
    fontWeight: "700",
    lineHeight: "1.5",
    boxShadow: "0 1px 3px rgba(0,0,0,.35)",
    // **inline で position を書き換えない。**MapLibre の印は `position: absolute` で地点へ置かれる。
    // ここを `relative` にしていたので、名札が地図の中で縦に積まれ、**後から入れた側の札が、
    // 先の札の高さぶん下にずれた**（出発の尖りが地点より 34px 下を指していた・0.15.0 まで）
    position: "absolute",
    top: "0",
    left: "0",
    // **幅を中身に合わせる。**指定しないと、札が地図の端まで伸びて帯になる
    // （2026-11-13・手元で撮って見つけた）
    width: "max-content",
  });
  // **長い名前は文字だけを切る。**札そのものに overflow を付けると、下の尖りまで切れる
  const text = document.createElement("span");
  Object.assign(text.style, {
    display: "block",
    whiteSpace: "nowrap",
    maxWidth: "14em",
    overflow: "hidden",
    textOverflow: "ellipsis",
  });
  text.textContent = label;
  tag.append(text);
  // 下の尖り。**名札が指している地点を、丸 1 つぶんぼかさない**。
  // ピンをよけて名札を持ち上げたときは、細い線（stemLine）を伸ばして地点まで届かせる
  const tail = document.createElement("span");
  Object.assign(tail.style, {
    position: "absolute",
    left: "50%",
    top: "calc(100% + 1px)",
    transform: "translateX(-50%)",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    pointerEvents: "none",
  });
  const stemLine = document.createElement("span");
  Object.assign(stemLine.style, { display: "block", width: "2px", height: "0px", background: edge });
  const tip = document.createElement("span");
  Object.assign(tip.style, {
    display: "block",
    width: "0",
    height: "0",
    borderLeft: "6px solid transparent",
    borderRight: "6px solid transparent",
    borderTop: `7px solid ${edge}`,
  });
  tail.append(stemLine, tip);
  tag.append(tail);
  return { tag, tail, stemLine, tip };
}

/**
 * 名札の尖りを、ずらしたあとも地点へ向ける。
 * - 横へ dx ずらしたら、尖りは名札の中で左へ dx（地点の真上に残る）
 * - 持ち上げた・沈めたぶんだけ、細い線を伸ばす
 * - 下へ返したら、尖りを名札の上に付け、上を向ける
 *
 * @param {EndTag} end @param {number} dx @param {number} stem @param {boolean} below
 */
function pointTail(end, dx, stem, below) {
  Object.assign(end.tail.style, {
    left: `calc(50% - ${dx}px)`,
    top: below ? "auto" : "calc(100% + 1px)",
    bottom: below ? "calc(100% + 1px)" : "auto",
    flexDirection: below ? "column-reverse" : "column",
  });
  end.stemLine.style.height = `${stem}px`;
  Object.assign(end.tip.style, {
    borderTop: below ? "0" : `7px solid ${end.edge}`,
    borderBottom: below ? `7px solid ${end.edge}` : "0",
  });
}

/** @param {number} center @param {number} radius */
function circleAt(center, radius) {
  const circle = document.createElementNS(SVG_NS, "circle");
  circle.setAttribute("cx", String(center));
  circle.setAttribute("cy", String(center));
  circle.setAttribute("r", String(radius));
  return circle;
}
