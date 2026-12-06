/**
 * 歩いている人の現在地を、決まった道筋の上へ寄せて「次の角まで ◯m」を決める。
 * **ここは純粋関数**（位置情報と地図に触るのは `route-locate-dom.js`）。
 *
 * ## なぜ線へ寄せるのか
 *
 * 街中の GPS は 5〜10m ずれる。ふつうの地図は「どの道にいるか」から当てる必要があるが、
 * **ここでは道筋が前もって決まっている**（店ごとに 1 本）。だから測った点を線の上へ寄せるだけで、
 * 横のずれはほぼ消え、残るのは線に沿った前後のずれだけになる。
 * 経路の計算も、地図サーバーも要らない（静的配信のまま）。
 *
 * **位置はどこにも送らない。**この関数は受け取った座標から答えを返すだけで、外へ出す口を持たない。
 */
import { distance, routeLines } from "./walk.js";

/** 渡されなかったときの値（m） */
export const FOLLOW_DEFAULTS = {
  /** 線からこれより離れたら「経路から離れています」。**誤差の円がこれより大きければ、誤差のほうを使う** */
  offRoute: 25,
  /** 到着までこれより近ければ「到着しました」 */
  arrive: 15,
  /** 角をこれだけ過ぎるまでは、まだその角を見せる（GPS の前後のずれで、角の手前と先を行き来する） */
  passed: 5,
  /** これより近い案内は、同じ 1 つの角として数える（先に渡したほうを残す） */
  sameCorner: 10,
  /** これより近い角は「この角で」 */
  atCorner: 10,
  /** 距離は何 m 単位で見せるか（`walk.js` と同じ） */
  roundTo: 10,
};

const RAD = Math.PI / 180;
const M_PER_DEG = 111_195;

/**
 * @typedef {[number, number]} LngLat
 * @typedef {{ points: LngLat[], along: number[], total: number }} Track
 * @typedef {"start" | "corner" | "end"} CornerKind
 * @typedef {{ at: number, text: string, image: string | null, kind: CornerKind }} Corner
 * @typedef {{ meters: number, text: string, image: string | null, kind: CornerKind }} NextCorner
 *   `kind` は案内の置き場所。出発の点（駅の出口の写真）・途中の角・到着の点（店の入口の写真）
 * @typedef {{
 *   onRoute: boolean, arrived: boolean, offset: number, remaining: number,
 *   next: NextCorner | null, shown: LngLat,
 * }} FollowState
 */

/**
 * 寄せる先の線。**線が何本あっても、渡された順に 1 本へ繋ぐ**（`walk.js` の両端と同じ考え方）。
 * @param {any} data GeoJSON
 * @returns {Track | null} 線が無ければ null
 */
export function routeTrack(data) {
  const points = routeLines(data).flat();
  if (points.length < 2) return null;
  /** @type {number[]} */
  const along = [0];
  for (let i = 1; i < points.length; i += 1) {
    along.push(/** @type {number} */ (along[i - 1]) + distance(/** @type {LngLat} */ (points[i - 1]), /** @type {LngLat} */ (points[i])));
  }
  return { points, along, total: /** @type {number} */ (along[along.length - 1]) };
}

/**
 * 点を線の上へ寄せる。**歩く距離では平面とみなして足りる**（辺ごとに、その始まりを原点にした m の平面）。
 * 線の外（出発の手前・到着の先）へは伸ばさない。
 *
 * @param {Track} track @param {LngLat} lngLat
 * @returns {{ lngLat: LngLat, at: number, offset: number }}
 */
export function snapToRoute(track, lngLat) {
  /** @type {{ lngLat: LngLat, at: number, offset: number } | null} */
  let best = null;
  for (let i = 1; i < track.points.length; i += 1) {
    const a = /** @type {LngLat} */ (track.points[i - 1]);
    const b = /** @type {LngLat} */ (track.points[i]);
    const scale = Math.cos(a[1] * RAD) * M_PER_DEG;
    const bx = (b[0] - a[0]) * scale;
    const by = (b[1] - a[1]) * M_PER_DEG;
    const px = (lngLat[0] - a[0]) * scale;
    const py = (lngLat[1] - a[1]) * M_PER_DEG;
    const length2 = bx * bx + by * by;
    const t = length2 === 0 ? 0 : Math.min(1, Math.max(0, (px * bx + py * by) / length2));
    /** @type {LngLat} */
    const foot = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const offset = distance(lngLat, foot);
    // **同じ近さなら、先の辺を取らない。**折り返す道で、先の辺へ飛ばない
    if (best === null || offset < best.offset) {
      const span = /** @type {number} */ (track.along[i]) - /** @type {number} */ (track.along[i - 1]);
      best = { lngLat: foot, at: /** @type {number} */ (track.along[i - 1]) + span * t, offset };
    }
  }
  return /** @type {{ lngLat: LngLat, at: number, offset: number }} */ (best);
}

/**
 * 案内（書いたもの・線の形から作ったもの）を、線の上の距離の順に並べる。
 * **同じ角に 2 つ並んだら、先に渡したほうを残す**——呼ぶ側は書いた案内を先に渡す
 * （地図の上でも、書いた案内のそばには自動の案内を重ねない。`walk.js` の `nearExplicit`）。
 *
 * @param {Track} track
 * **線の形から作った角は `kind: "corner"` を付けて渡す。**付けない案内（人が書いた点）は、
 * 両端から 15m の内側なら出発・到着の点として扱う。距離だけで決めると、出発のすぐ先の本物の角が
 * 「出発地点」に化けて、曲がる案内が出ない（2026-12-06 のレビュー）。
 *
 * @param {readonly { lngLat: LngLat, text: string, image: string | null, kind?: CornerKind }[]} steps
 * @returns {Corner[]}
 */
export function routeCorners(track, steps) {
  /** @type {Corner[]} */
  const kept = [];
  for (const step of steps) {
    if (typeof step?.text !== "string" || step.text.trim() === "") continue;
    const point = step.lngLat;
    if (!Array.isArray(point) || !Number.isFinite(point[0]) || !Number.isFinite(point[1])) continue;
    const { at } = snapToRoute(track, step.lngLat);
    if (kept.some((corner) => Math.abs(corner.at - at) < FOLLOW_DEFAULTS.sameCorner)) continue;
    kept.push({ at, text: step.text, image: step.image ?? null, kind: step.kind ?? cornerKind(at, track.total) });
  }
  return [...kept].sort((a, b) => a.at - b.at);
}

/** @param {number} meters */
function roundMeters(meters) {
  const unit = FOLLOW_DEFAULTS.roundTo;
  return Math.max(0, Math.round(meters / unit) * unit);
}

/**
 * いまの位置から、画面に出すものを決める。
 *
 * - 線の近くにいれば、**地図に出す点は線の上へ寄せたほう**
 * - 線から離れたら、寄せずに測ったままの点を出す（寄せると、迷っていることが画面から消える）
 * - 「離れた」の線引きは、**誤差の円が大きければ誤差のほう**（測れていない距離で迷子扱いしない）
 *
 * @param {{ track: Track, corners: readonly Corner[], lngLat: LngLat, accuracy?: number }} input
 * @returns {FollowState}
 */
export function followState({ track, corners, lngLat, accuracy }) {
  const snapped = snapToRoute(track, lngLat);
  const limit = Math.max(FOLLOW_DEFAULTS.offRoute, Number.isFinite(accuracy) ? Number(accuracy) : 0);
  const onRoute = snapped.offset <= limit;
  const left = track.total - snapped.at;
  const corner = corners.find((c) => c.at >= snapped.at - FOLLOW_DEFAULTS.passed);
  return {
    onRoute,
    arrived: onRoute && left <= FOLLOW_DEFAULTS.arrive,
    offset: snapped.offset,
    remaining: roundMeters(left),
    next: corner
      ? {
          meters: roundMeters(Math.max(0, corner.at - snapped.at)),
          text: corner.text,
          image: corner.image,
          // **両端の案内は角ではない。**「次の角まで」と言うと、もう 1 つ曲がると読める
          kind: corner.kind,
        }
      : null,
    shown: onRoute ? snapped.lngLat : lngLat,
  };
}

/** @param {number} at @param {number} total @returns {CornerKind} */
function cornerKind(at, total) {
  if (at >= total - FOLLOW_DEFAULTS.arrive) return "end";
  if (at <= FOLLOW_DEFAULTS.arrive) return "start";
  return "corner";
}

/**
 * 画面の 1 行目。**角の文（「ローソンの角を左へ」）は別の行に出す**——ここは距離だけ。
 * @param {FollowState} state
 */
export function formatFollow(state) {
  if (!state.onRoute) return `経路から ${roundMeters(state.offset)}m 離れています`;
  if (state.arrived) return "到着しました";
  if (state.next === null || state.next.kind === "end") return `到着まで ${state.remaining}m`;
  if (state.next.kind === "start") return "出発地点";
  if (state.next.meters < FOLLOW_DEFAULTS.atCorner) return "この角で";
  return `次の角まで ${state.next.meters}m`;
}

/**
 * 位置が使えない理由。**黙って失敗させない**（iPhone の Safari は、埋め込みで止められても何も言わない）。
 *
 * - `message` … 歩く人に見せる文
 * - `hint`    … 置いた人（導入先）に向けた直し方。画面ではなくログへ出す
 *
 * @param {{ secure: boolean, hasApi: boolean, inFrame: boolean, policyAllows?: boolean, code?: number }} input
 *   `policyAllows` は Permissions Policy が位置を許しているか（Chrome は分かる・Safari は分からない＝undefined）。
 *   `code` は `GeolocationPositionError.code`（1 断られた・2 測れない・3 時間切れ）
 * @returns {{ message: string, hint: string } | null}
 */
export function locateProblem({ secure, hasApi, inFrame, policyAllows, code }) {
  const frameHint = '埋め込む側の <iframe> に allow="geolocation" を付けてください（付いていないと、iPhone の Safari は黙って失敗します）';
  if (!secure) {
    return { message: "位置が使えません（この頁は暗号化されていません）", hint: "位置情報は HTTPS の頁でしか使えません" };
  }
  if (!hasApi) return { message: "位置が使えません（このブラウザは位置情報に対応していません）", hint: "navigator.geolocation がありません" };
  if (inFrame && policyAllows === false) return { message: "位置が使えません（埋め込みの設定で止められています）", hint: frameHint };
  if (code === 1) {
    return inFrame
      ? { message: "位置が使えません（許可されていないか、埋め込みの設定で止められています）", hint: frameHint }
      : { message: "位置が使えません（位置の許可が切られています。ブラウザの設定で許可してください）", hint: "利用者が位置の許可を断りました" };
  }
  if (code === 2) return { message: "位置が使えません（いまの場所を測れません。地下や屋内では測れないことがあります）", hint: "POSITION_UNAVAILABLE" };
  if (code === 3) return { message: "位置が使えません（測るのに時間がかかりすぎました）", hint: "TIMEOUT" };
  return null;
}
