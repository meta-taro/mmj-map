import { describe, expect, it } from "vitest";

import {
  FOLLOW_DEFAULTS,
  followState,
  formatFollow,
  locateProblem,
  routeCorners,
  routeTrack,
  snapToRoute,
} from "../src/follow.js";

/**
 * 歩いている人の現在地を、決まった道筋の上へ寄せて「次の角まで ◯m」を出す。
 *
 * **道筋は前もって決まっている**（店ごとに 1 本）。だから GPS の点を線の上へ寄せるだけで、
 * 街中で 5〜10m ある横のずれはほぼ消える。経路の計算もサーバーも要らない。
 */

const M_PER_DEG_LAT = 111_195;
const lat0 = 35;
const lng0 = 135.5;
const dLng = (/** @type {number} */ m) => m / (M_PER_DEG_LAT * Math.cos((lat0 * Math.PI) / 180));
const dLat = (/** @type {number} */ m) => m / M_PER_DEG_LAT;
/** 東へ `east` m、北へ `north` m の点 */
const at = (/** @type {number} */ east, /** @type {number} */ north) =>
  /** @type {[number, number]} */ ([lng0 + dLng(east), lat0 + dLat(north)]);

/** 東へ 100m 歩いて、北へ 100m 曲がる道 */
const L_ROUTE = {
  type: "FeatureCollection",
  features: [
    { type: "Feature", properties: { from: "A2 出口", to: "店" }, geometry: { type: "LineString", coordinates: [at(0, 0), at(100, 0), at(100, 100)] } },
  ],
};

describe("routeTrack", () => {
  it("線の点と、始まりからの距離を返す", () => {
    const track = routeTrack(L_ROUTE);
    expect(track?.points).toHaveLength(3);
    expect(track?.total).toBeCloseTo(200, 0);
  });

  it("線が無ければ null（現在地を寄せる先が無い）", () => {
    expect(routeTrack({ type: "FeatureCollection", features: [] })).toBeNull();
    expect(routeTrack(null)).toBeNull();
  });
});

describe("snapToRoute", () => {
  const track = /** @type {NonNullable<ReturnType<typeof routeTrack>>} */ (routeTrack(L_ROUTE));

  it("横へ 8m ずれた点を、線の上へ寄せる", () => {
    const snapped = snapToRoute(track, at(40, 8));
    expect(snapped.at).toBeCloseTo(40, 0);
    expect(snapped.offset).toBeCloseTo(8, 0);
    expect(snapped.lngLat[1]).toBeCloseTo(lat0, 6);
  });

  it("曲がったあとの点は、2 本目の辺の上に寄る", () => {
    const snapped = snapToRoute(track, at(105, 30));
    expect(snapped.at).toBeCloseTo(130, 0);
    expect(snapped.offset).toBeCloseTo(5, 0);
  });

  it("出発より手前の点は、出発に寄る（線の外へ伸ばさない）", () => {
    const snapped = snapToRoute(track, at(-20, 0));
    expect(snapped.at).toBe(0);
    expect(snapped.offset).toBeCloseTo(20, 0);
  });
});

describe("routeCorners", () => {
  const track = /** @type {NonNullable<ReturnType<typeof routeTrack>>} */ (routeTrack(L_ROUTE));

  it("案内を、線の上の距離の順に並べる", () => {
    const corners = routeCorners(track, [
      { lngLat: at(100, 0), text: "ローソンの角を左へ", image: "./lawson.jpg" },
      { lngLat: at(50, 2), text: "信号を渡る", image: null },
    ]);
    expect(corners.map((corner) => corner.text)).toEqual(["信号を渡る", "ローソンの角を左へ"]);
    expect(corners[1]?.at).toBeCloseTo(100, 0);
    expect(corners[1]?.image).toBe("./lawson.jpg");
  });

  it("同じ角に書いた案内と自動の案内が並んだら、先に渡したほう（書いたほう）を残す", () => {
    const corners = routeCorners(track, [
      { lngLat: at(100, 0), text: "看板の角を左へ", image: "./sign.jpg" },
      { lngLat: at(101, 0), text: "左へ（その先 100m）", image: null },
    ]);
    expect(corners).toHaveLength(1);
    expect(corners[0]?.text).toBe("看板の角を左へ");
  });

  it("座標の読めない案内は数えない（壊れたデータで落ちない）", () => {
    expect(routeCorners(track, [/** @type {any} */ ({ text: "左へ", image: null }), { lngLat: /** @type {any} */ (["a", 1]), text: "右へ", image: null }])).toEqual([]);
  });

  it("線の形から作った角は、両端の近くでも角のまま（出発・到着と取り違えない）", () => {
    const short = routeTrack({ type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [at(0, 0), at(12, 0), at(12, 40)] } }] });
    const corners = routeCorners(/** @type {any} */ (short), [{ lngLat: at(12, 0), text: "左へ", image: null, kind: "corner" }]);
    expect(corners[0]?.kind).toBe("corner");
    expect(formatFollow(followState({ track: /** @type {any} */ (short), corners, lngLat: at(2, 0), accuracy: 5 }))).toBe("次の角まで 10m");
  });

  it("文の無い案内は数えない", () => {
    expect(routeCorners(track, [{ lngLat: at(100, 0), text: "", image: null }])).toEqual([]);
  });
});

describe("followState", () => {
  const track = /** @type {NonNullable<ReturnType<typeof routeTrack>>} */ (routeTrack(L_ROUTE));
  const corners = routeCorners(track, [{ lngLat: at(100, 0), text: "ローソンの角を左へ", image: "./lawson.jpg" }]);

  it("角の手前では、次の角までの距離とその角の写真を返す", () => {
    const state = followState({ track, corners, lngLat: at(20, 6), accuracy: 10 });
    expect(state.onRoute).toBe(true);
    expect(state.next?.meters).toBe(80);
    expect(state.next?.image).toBe("./lawson.jpg");
    expect(state.remaining).toBe(180);
    // 地図に出す点は、線の上へ寄せたほう
    expect(state.shown[1]).toBeCloseTo(lat0, 6);
  });

  it("角を過ぎたら、次は到着（角は残らない）", () => {
    const state = followState({ track, corners, lngLat: at(100, 40), accuracy: 10 });
    expect(state.next).toBeNull();
    expect(state.remaining).toBe(60);
    expect(state.arrived).toBe(false);
  });

  it("到着の近くまで来たら、着いたと返す", () => {
    const state = followState({ track, corners, lngLat: at(100, 95), accuracy: 10 });
    expect(state.arrived).toBe(true);
  });

  it("線から大きく離れたら、寄せずに測ったままの点を出す", () => {
    const raw = at(50, 60);
    const state = followState({ track, corners, lngLat: raw, accuracy: 10 });
    expect(state.onRoute).toBe(false);
    expect(state.shown).toEqual(raw);
    expect(state.offset).toBeGreaterThan(FOLLOW_DEFAULTS.offRoute);
  });

  it("到着の点に置いた案内（店の入口の写真）は、角ではなく到着として返す", () => {
    const withGoal = routeCorners(track, [{ lngLat: at(100, 100), text: "ガラス扉が入口", image: "./door.jpg" }]);
    const state = followState({ track, corners: withGoal, lngLat: at(100, 40), accuracy: 10 });
    expect(state.next).toEqual({ meters: 60, text: "ガラス扉が入口", image: "./door.jpg", kind: "end" });
    expect(formatFollow(state)).toBe("到着まで 60m");
  });

  it("出発の点に置いた案内は、角ではなく出発として返す", () => {
    const withStart = routeCorners(track, [
      { lngLat: at(0, 0), text: "A2 出口を出て右", image: "./exit.jpg" },
      { lngLat: at(100, 0), text: "ローソンの角を左へ", image: null },
    ]);
    expect(followState({ track, corners: withStart, lngLat: at(2, 3), accuracy: 10 }).next?.kind).toBe("start");
    expect(followState({ track, corners: withStart, lngLat: at(30, 3), accuracy: 10 }).next?.kind).toBe("corner");
  });

  it("誤差が大きいときは、その誤差の内側なら離れたと言わない", () => {
    const state = followState({ track, corners, lngLat: at(50, 40), accuracy: 60 });
    expect(state.onRoute).toBe(true);
  });
});

describe("formatFollow", () => {
  /** @param {Partial<ReturnType<typeof followState>>} part */
  const state = (part) => /** @type {ReturnType<typeof followState>} */ ({
    onRoute: true,
    arrived: false,
    offset: 0,
    remaining: 180,
    next: null,
    shown: at(0, 0),
    ...part,
  });

  it("次の角までの距離", () => {
    expect(formatFollow(state({ next: { meters: 80, text: "左へ", image: null, kind: "corner" } }))).toBe("次の角まで 80m");
  });

  it("角のすぐそばでは「この角で」", () => {
    expect(formatFollow(state({ next: { meters: 0, text: "左へ", image: null, kind: "corner" } }))).toBe("この角で");
  });

  it("出発の点の案内（駅の出口の写真）は「出発地点」", () => {
    expect(formatFollow(state({ next: { meters: 0, text: "A2 出口を出て右", image: null, kind: "start" } }))).toBe("出発地点");
  });

  it("角が残っていなければ到着までの距離", () => {
    expect(formatFollow(state({ remaining: 60 }))).toBe("到着まで 60m");
  });

  it("着いたら着いたと言う", () => {
    expect(formatFollow(state({ arrived: true }))).toBe("到着しました");
  });

  it("線から離れたら、離れた距離を言う", () => {
    expect(formatFollow(state({ onRoute: false, offset: 43 }))).toBe("経路から 40m 離れています");
  });
});

describe("locateProblem", () => {
  const ok = { secure: true, hasApi: true, policyAllows: true, inFrame: false };

  it("使えるときは null", () => {
    expect(locateProblem(ok)).toBeNull();
  });

  it("HTTPS でなければ、測る前に断る", () => {
    expect(locateProblem({ ...ok, secure: false })?.message).toContain("位置が使えません");
    expect(locateProblem({ ...ok, secure: false })?.hint).toContain("HTTPS");
  });

  it("埋め込みで位置が止められていたら、iframe の allow を言う", () => {
    const problem = locateProblem({ ...ok, inFrame: true, policyAllows: false });
    expect(problem?.message).toContain("位置が使えません");
    expect(problem?.hint).toContain('allow="geolocation"');
  });

  it("埋め込みで断られたら（Safari は policy を教えない）、iframe の allow も疑う", () => {
    const problem = locateProblem({ ...ok, inFrame: true, policyAllows: undefined, code: 1 });
    expect(problem?.hint).toContain('allow="geolocation"');
  });

  it("埋め込みでなく断られたら、許可を切られている", () => {
    expect(locateProblem({ ...ok, code: 1 })?.message).toContain("許可");
  });

  it("測れない・時間切れも、黙らずに言う", () => {
    expect(locateProblem({ ...ok, code: 2 })?.message).toContain("位置が使えません");
    expect(locateProblem({ ...ok, code: 3 })?.message).toContain("位置が使えません");
  });

  it("位置情報の無いブラウザ", () => {
    expect(locateProblem({ ...ok, hasApi: false })?.message).toContain("位置が使えません");
  });
});
