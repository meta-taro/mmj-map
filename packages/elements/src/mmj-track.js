/**
 * `<mmj-track>` — GPS ログを地図の上で再生する。
 *
 * ```html
 * <mmj-map tiles="./tiles/demo.pmtiles" style-url="./styles/modern-light.json">
 *   <mmj-track src="./data/morning-walk.gpx" fit follow></mmj-track>
 * </mmj-map>
 * ```
 *
 * - `src`      … ログの URL。GPX か GeoJSON（線と `properties.coordTimes`／`times`、または `time` の付いた点）
 * - `color`    … 線と点の色。無ければ地図のテーマカラー
 * - `speed`    … 実際の何倍で流すか。無ければ、全体がおよそ 1 分で流れる倍率を選ぶ
 * - `fit`      … 読んだら、ログ全体が入るように寄せる
 * - `follow`   … 再生中、今の位置が画面の縁へ寄ったら地図を寄せ直す
 * - `autoplay` … 読んだらすぐ再生する
 * - `loop`     … 終わったら頭から流し直す
 *
 * 出来事: `mmj-track-ready`（読めた。長さ・距離）、`mmj-track-time`（時刻が進んだ・飛んだ）。
 * 頁から `play()`・`pause()`・`seek(経った ms)` で動かせる。
 *
 * **ログは MMJ が持たない**（D-001）。どこへも送らない。読むのは置いた側が指した URL だけ。
 * 決めごとは `track.js`、操作盤は `track-player-dom.js`。
 */
import { whenStyleReady } from "./style-ready.js";
import { autoSpeed, nextSpeed, positionAt, readTrack, speedAt, trackSpan, trailTo } from "./track.js";
import { createPlayer } from "./track-player-dom.js";
import { autoplays } from "./motion.js";

let serial = 0;

/** 色の既定（`<mmj-route>` と同じ） */
const DEFAULT_COLOR = "#3FB1CE";

/** 1 回の描画で進める実時間の上限（ms）。裏のタブから戻ると前の描画から何十秒も空き、×1000 だと何時間ぶん飛ぶ */
const MAX_TICK = 250;

/** 今の位置がこの割合より縁へ寄ったら、地図を寄せ直す（`follow` のとき） */
const KEEP_IN_VIEW = 0.2;

/** `fit` で寄せるときの余白（px）。下は操作盤のぶん広く空ける */
const FIT_PADDING = { top: 48, right: 48, bottom: 120, left: 48 };

/**
 * @typedef {import("./track.js").Track} Track
 */

/** @param {string | null} value */
function readNumber(value) {
  if (typeof value !== "string" || value.trim() === "") return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

export class MmjTrack extends HTMLElement {
  /** 地図とスタイルを待っているあいだの、待ちを外す口 @type {(() => void) | null} */
  stopWaiting = null;

  /** @type {any} */
  owner = null;

  /** 付けた地図 @type {any} */
  map = null;

  /** @type {Track | null} */
  track = null;

  /** 始まりから経った時間（ms） */
  elapsed = 0;

  /** 実際の何倍で流すか */
  speed = 1;

  playing = false;

  /** @type {number | null} */
  frame = null;

  /** 前の描画の時刻（`performance.now()`） @type {number | null} */
  lastTick = null;

  /** @type {ReturnType<typeof createPlayer> | null} */
  player = null;

  /** @type {string[]} */
  layerIds = [];

  /** @type {string[]} */
  sourceIds = [];

  /** 動く線と点の source @type {string | null} */
  liveSourceId = null;

  /** 何回目の読み込みか。**外したら進める。**読み込みの途中で外して付け直すと、前の読み込みも描いてしまう */
  loads = 0;

  /** 読み込む前に頼まれた時刻（ms）。読めたら効かせる @type {number | null} */
  pendingSeek = null;

  connectedCallback() {
    const parent = this.closest("mmj-map");
    if (!parent) return void console.error("[mmj-track] <mmj-map> の中に置いてください");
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
    this.loads++;
    this.pause();
    const map = this.map;
    this.map = null;
    if (!map) return;
    if (this.player) map.removeControl(this.player.control);
    this.player = null;
    // **付けた順の逆で外す。**layer を残したまま source を消すと地図が落ちる
    try {
      for (const id of this.layerIds) if (map.getLayer(id)) map.removeLayer(id);
      for (const id of this.sourceIds) if (map.getSource(id)) map.removeSource(id);
    } catch (error) {
      console.error("[mmj-track] 外せませんでした", error);
    }
    this.layerIds = [];
    this.sourceIds = [];
    this.liveSourceId = null;
  }

  /** @param {any} map */
  #attach(map) {
    this.map = map;
    this.style.display = "none"; // ログは地図の上に出る。要素そのものは場所を取らない
    this.stopWaiting = whenStyleReady(map, () => void this.#load(map));
  }

  /** @param {any} map */
  async #load(map) {
    const src = this.getAttribute("src");
    if (!src) return void console.error("[mmj-track] src にログ（GPX か GeoJSON）の URL が要ります");
    const load = ++this.loads;
    try {
      const response = await fetch(src);
      if (!response.ok) throw new Error(`ログを取得できません: ${src} -> HTTP ${response.status}`);
      const track = readTrack(await response.text());
      // **待っている間に外されていたら、何も足さない。**ここで足したものは誰も消さない
      // 同じ地図でも、外して付け直したあとの読み込みでなければ捨てる（レビューの指摘・2 重に描いて片方が残った）
      if (this.map !== map || this.loads !== load) return;
      this.#draw(map, track);
    } catch (error) {
      // 握り潰さない。**地図は殺さない**——ログが出ないだけにする
      console.error("[mmj-track]", error);
    }
  }

  /** @param {any} map @param {Track} track */
  #draw(map, track) {
    this.track = track;
    const id = this.getAttribute("layer-id") || `mmj-track-${++serial}`;
    const color = this.getAttribute("color") ?? this.owner?.accent ?? DEFAULT_COLOR;
    const casing = this.owner?.theme?.background ?? "#ffffff";
    const allId = `${id}-all`;
    const liveId = `${id}-live`;

    // **付けたそばから覚える。**途中で落ちても、外すときに付けた分だけは消せる
    map.addSource(allId, { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: track.coords } } });
    this.sourceIds.push(allId);
    map.addSource(liveId, { type: "geojson", data: this.#liveData(0) });
    this.sourceIds.push(liveId);
    const layers = [
      // 通る前の線は薄く。**どこまで行くのかを先に見せる**
      { id: `${id}-all`, type: "line", source: allId, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": color, "line-width": 4, "line-opacity": 0.45 } },
      { id: `${id}-trail`, type: "line", source: liveId, filter: ["==", ["geometry-type"], "LineString"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": color, "line-width": 5 } },
      { id: `${id}-dot`, type: "circle", source: liveId, filter: ["==", ["geometry-type"], "Point"], paint: { "circle-radius": 8, "circle-color": color, "circle-stroke-color": casing, "circle-stroke-width": 3 } },
    ];
    for (const layer of layers) {
      map.addLayer(layer);
      this.layerIds.push(layer.id);
    }
    this.liveSourceId = liveId;

    const duration = this.#duration();
    this.speed = readNumber(this.getAttribute("speed")) ?? autoSpeed(duration);
    this.player = createPlayer({
      duration,
      speed: this.speed,
      onToggle: () => (this.playing ? this.pause() : this.play()),
      onSeek: (elapsed) => this.seek(elapsed),
      onSpeed: (step) => {
        this.speed = nextSpeed(this.speed, step);
        this.player?.setSpeed(this.speed);
      },
    });
    map.addControl(this.player.control, "bottom-left");

    if (this.hasAttribute("fit")) {
      const lngs = track.coords.map((c) => c[0]);
      const lats = track.coords.map((c) => c[1]);
      map.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding: FIT_PADDING, duration: 0 });
    }

    this.dispatchEvent(
      new CustomEvent("mmj-track-ready", {
        bubbles: true,
        detail: { ...trackSpan(track), points: track.coords.length },
      }),
    );
    if (this.pendingSeek !== null) this.elapsed = Math.min(this.pendingSeek, duration);
    this.pendingSeek = null;
    this.#show();
    if (autoplays(this)) this.play();
  }

  #duration() {
    return this.track ? trackSpan(this.track).duration : 0;
  }

  /** @param {number} elapsed */
  #liveData(elapsed) {
    const track = this.track;
    if (!track) return { type: "FeatureCollection", features: [] };
    const time = trackSpan(track).start + elapsed;
    const trail = trailTo(track, time);
    const here = positionAt(track, time).lngLat;
    /** @type {any[]} */
    const features = [{ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: here } }];
    // **線は 2 点から。**1 点の線を渡すと MapLibre が描けずに警告を出す
    if (trail.length >= 2) features.unshift({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: trail } });
    return { type: "FeatureCollection", features };
  }

  /** 今の時刻を地図と操作盤へ出し、頁へ知らせる */
  #show() {
    const track = this.track;
    const map = this.map;
    if (!track || !map || this.liveSourceId === null) return;
    map.getSource(this.liveSourceId)?.setData(this.#liveData(this.elapsed));
    const time = trackSpan(track).start + this.elapsed;
    const kmh = speedAt(track, time);
    const lngLat = positionAt(track, time).lngLat;
    this.player?.setTime(this.elapsed, kmh);
    // **寄せている最中は頼み直さない。**描くたびに easeTo を呼ぶと前の動きが打ち切られ、いつまでも寄らない
    // （手元で実際に、点が画面の下の縁に張り付いたまま進んだ）
    if (this.playing && this.hasAttribute("follow") && !map.isMoving() && !this.#inView(lngLat)) map.easeTo({ center: lngLat, duration: 500 });
    this.dispatchEvent(
      new CustomEvent("mmj-track-time", { bubbles: true, detail: { time, elapsed: this.elapsed, lngLat, kmh, playing: this.playing } }),
    );
  }

  /** @param {[number, number]} lngLat */
  #inView(lngLat) {
    const map = this.map;
    const { x, y } = map.project(lngLat);
    const container = map.getContainer();
    const width = container.clientWidth;
    const height = container.clientHeight;
    return x >= width * KEEP_IN_VIEW && x <= width * (1 - KEEP_IN_VIEW) && y >= height * KEEP_IN_VIEW && y <= height * (1 - KEEP_IN_VIEW);
  }

  /** 再生する。終わりに居れば頭から */
  play() {
    if (!this.track || this.playing) return;
    if (this.elapsed >= this.#duration()) this.elapsed = 0;
    this.playing = true;
    this.lastTick = null;
    this.player?.setPlaying(true);
    this.frame = requestAnimationFrame((now) => this.#tick(now));
  }

  /** 止める。**見えないところで回し続けない** */
  pause() {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
    if (!this.playing) return;
    this.playing = false;
    this.player?.setPlaying(false);
    this.#show();
  }

  /**
   * 好きな時刻へ飛ぶ。
   * @param {number} elapsed 始まりから経った ms
   */
  seek(elapsed) {
    const wanted = Math.max(0, Number(elapsed) || 0);
    // **読む前なら覚えておく。**頁は読み終わりを待たずに呼ぶことがある
    if (!this.track) return void (this.pendingSeek = wanted);
    this.elapsed = Math.min(wanted, this.#duration());
    this.#show();
  }

  /** @param {number} now */
  #tick(now) {
    if (!this.playing) return;
    if (this.lastTick !== null) this.elapsed += Math.min(now - this.lastTick, MAX_TICK) * this.speed;
    this.lastTick = now;
    const duration = this.#duration();
    if (this.elapsed >= duration) {
      if (this.hasAttribute("loop")) {
        this.elapsed = 0;
      } else {
        this.elapsed = duration;
        this.pause();
        return;
      }
    }
    this.#show();
    this.frame = requestAnimationFrame((next) => this.#tick(next));
  }
}
