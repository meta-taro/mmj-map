/**
 * `<mmj-route locate>` の画面側。位置情報を受け、地図に現在地と誤差の円を描き、
 * 隅の札に「次の角まで ◯m」とその角の写真を出す。**判断は `follow.js`（純粋関数）。**
 *
 * - **押すまで位置を求めない。**頁を開いただけで許可を聞くと、断られやすく、断られると二度と聞けない
 * - **位置はどこにも送らない。**受けた座標は、この頁の地図に描くだけ
 * - **使えないときは黙らない。**理由を札に出し、直し方（導入先向け）はログへ出す
 */
import { circleFeature } from "./circle.js";
import { followState, formatFollow, locateProblem } from "./follow.js";
import { isSafeImage } from "./popup.js";

/**
 * 位置の求め方。**高い精度で、5 秒より古い値は使わない。**
 * **時間切れを入れない**（`<mmj-map locate>` と同じ理由）。駅の地下から出た直後や通信の弱い所では、
 * 最初の測位に数十秒かかる。切ると、効いてほしい場面で自分から諦める。
 */
const WATCH_OPTIONS = { enableHighAccuracy: true, maximumAge: 5000 };

/** 最初の 1 回だけ、現在地へ寄せる倍率（これより引いていれば寄る） */
const FIRST_FIX_ZOOM = 17;

/** 現在地がこの割合より縁へ寄ったら、地図を現在地へ寄せ直す（上下左右それぞれ） */
const KEEP_IN_VIEW = 0.15;

/** 誤差が読めないときの円（m） */
const UNKNOWN_ACCURACY = 30;

/**
 * @typedef {import("./follow.js").Track} Track
 * @typedef {import("./follow.js").Corner} Corner
 */

/**
 * 位置が使えるか、測る前に分かる範囲で調べる。
 * @returns {{ message: string, hint: string } | null}
 */
function preflight() {
  const doc = /** @type {any} */ (document);
  const policy = doc.permissionsPolicy ?? doc.featurePolicy;
  const allows = typeof policy?.allowsFeature === "function" ? Boolean(policy.allowsFeature("geolocation")) : undefined;
  return locateProblem({
    secure: window.isSecureContext,
    hasApi: "geolocation" in navigator,
    inFrame: window.self !== window.top,
    policyAllows: allows,
  });
}

/** @param {{ message: string, hint: string }} problem */
function report(problem) {
  // 握り潰さない。導入先が直せるのはログを読んだときだけ
  console.warn(`[mmj-route] ${problem.message} — ${problem.hint}`);
}

/**
 * 現在地の部品を組む。返す `control` を `map.addControl` に渡す。
 *
 * @param {{
 *   map: any, id: string, track: Track, corners: Corner[], color: string,
 *   onState: (detail: ReturnType<typeof followState> & { accuracy: number }) => void,
 * }} input
 */
export function createLocator({ map, id, track, corners, color, onState }) {
  const sourceId = `${id}-me`;
  const layers = [
    { id: `${id}-me-accuracy`, type: "fill", source: sourceId, filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": color, "fill-opacity": 0.15 } },
    { id: `${id}-me-dot`, type: "circle", source: sourceId, filter: ["==", ["geometry-type"], "Point"], paint: { "circle-radius": 7, "circle-color": color, "circle-stroke-color": "#ffffff", "circle-stroke-width": 3 } },
  ];

  const box = document.createElement("div");
  box.className = "maplibregl-ctrl maplibregl-ctrl-group mmj-route-locate";
  Object.assign(box.style, { padding: "6px", maxWidth: "min(260px, calc(100vw - 32px))", fontSize: "13px", lineHeight: "1.5" });
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.textContent = "現在地で案内";
  toggle.setAttribute("aria-pressed", "false");
  Object.assign(toggle.style, { width: "auto", height: "auto", minHeight: "36px", padding: "4px 10px", font: "inherit", fontWeight: "600", cursor: "pointer" });
  const status = document.createElement("div");
  status.setAttribute("role", "status");
  status.hidden = true;
  const headline = document.createElement("strong");
  headline.style.display = "block";
  const detail = document.createElement("span");
  detail.style.display = "block";
  const photo = document.createElement("img");
  photo.alt = "";
  photo.hidden = true;
  // **読めない写真は枠ごと消す。**空の枠だけ残ると、壊れているように見える
  photo.addEventListener("error", () => {
    photo.hidden = true;
  });
  Object.assign(photo.style, { display: "block", width: "100%", maxHeight: "120px", objectFit: "cover", borderRadius: "6px", marginTop: "4px" });
  status.append(headline, detail, photo);
  box.append(toggle, status);

  /** @type {number | null} */
  let watchId = null;
  let firstFix = true;

  const say = (/** @type {string} */ line, /** @type {string} */ sub = "", /** @type {string | null} */ image = null) => {
    status.hidden = false;
    headline.textContent = line;
    detail.textContent = sub;
    detail.hidden = sub === "";
    const usable = image !== null && isSafeImage(image);
    photo.hidden = !usable;
    if (usable && photo.getAttribute("src") !== image) photo.src = image;
  };

  const draw = (/** @type {any} */ data) => {
    const source = map.getSource(sourceId);
    if (source) return void source.setData(data);
    map.addSource(sourceId, { type: "geojson", data });
    for (const layer of layers) map.addLayer(layer);
  };

  const clear = () => {
    for (const layer of layers) if (map.getLayer(layer.id)) map.removeLayer(layer.id);
    if (map.getSource(sourceId)) map.removeSource(sourceId);
  };

  const stop = () => {
    if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    watchId = null;
    toggle.setAttribute("aria-pressed", "false");
    toggle.textContent = "現在地で案内";
  };

  /** @param {GeolocationPosition} position */
  const onPosition = (position) => {
    const accuracy = Number.isFinite(position.coords.accuracy) && position.coords.accuracy > 0 ? position.coords.accuracy : UNKNOWN_ACCURACY;
    /** @type {[number, number]} */
    const lngLat = [position.coords.longitude, position.coords.latitude];
    const state = followState({ track, corners, lngLat, accuracy });
    draw({ type: "FeatureCollection", features: [circleFeature(state.shown, accuracy), { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: state.shown } }] });
    const showCorner = state.onRoute && !state.arrived && state.next !== null;
    say(formatFollow(state), showCorner ? state.next?.text ?? "" : "", showCorner ? state.next?.image ?? null : null);
    if (firstFix) {
      firstFix = false;
      map.easeTo({ center: state.shown, zoom: Math.max(map.getZoom(), FIRST_FIX_ZOOM), duration: 600 });
    } else if (!inView(state.shown)) {
      // **歩くと現在地が画面の外へ出る。**縁へ寄ったら寄せ直す（毎回寄せると、地図を動かして先を見られない）
      map.easeTo({ center: state.shown, duration: 600 });
    }
    onState({ ...state, accuracy });
  };

  /**
   * 現在地が、縁から離れた見える所にあるか。**下は、この札に隠れる高さぶん狭める**。
   * @param {[number, number]} lngLat
   */
  const inView = (lngLat) => {
    const { x, y } = map.project(lngLat);
    const container = map.getContainer();
    const width = container.clientWidth;
    const height = container.clientHeight;
    const covered = box.getBoundingClientRect().height;
    return x >= width * KEEP_IN_VIEW && x <= width * (1 - KEEP_IN_VIEW) && y >= height * KEEP_IN_VIEW && y <= height * (1 - KEEP_IN_VIEW) - covered;
  };

  /** @param {GeolocationPositionError} error */
  const onError = (error) => {
    const problem = locateProblem({ secure: true, hasApi: true, inFrame: window.self !== window.top, code: error.code });
    if (problem === null) return;
    report(problem);
    say(problem.message);
    // **断られたら止める。**時間切れ・測れないは、歩けば測れることがあるので続ける
    if (error.code === 1) stop();
  };

  toggle.addEventListener("click", () => {
    if (watchId !== null) return void stop();
    const problem = preflight();
    if (problem !== null) {
      report(problem);
      return void say(problem.message);
    }
    firstFix = true;
    say("位置を測っています…");
    toggle.setAttribute("aria-pressed", "true");
    toggle.textContent = "案内を止める";
    watchId = navigator.geolocation.watchPosition(onPosition, onError, WATCH_OPTIONS);
  });

  const control = { onAdd: () => box, onRemove: () => box.remove() };
  return {
    control,
    /** 外れるときの片付け。**位置の見張りを残さない**（残すと、頁を離れるまで測り続ける） */
    remove() {
      stop();
      clear();
    },
  };
}
