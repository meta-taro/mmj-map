import { describe, expect, it } from "vitest";

import { findFloorPath, floorSteps, readFloor } from "../src/floor-route.js";

/**
 * 架空の小さな施設。駅口から入り、1 階を通って、階段かエレベーターで 2 階のカフェへ。
 *
 *   station ─ turn ─ stairs-1 ⇢ stairs-2 ─ cafe
 *                 └─ ev-1 ⇢ ev-2 ──────────┘
 *
 * **階段は近いが段がある。エレベーターは遠いが段が無い。**
 */
const facility = {
  version: 1,
  viewBox: [0, 0, 1200, 800],
  points: [
    { id: "station", name: "駅コンコース口", kind: "entrance", x: 100, y: 700, lng: null, lat: null },
    { id: "turn-1", name: "", kind: "turn", x: 300, y: 700 },
    { id: "stairs-1", name: "階段（1 階）", kind: "stairs", x: 400, y: 700 },
    { id: "stairs-2", name: "階段（2 階）", kind: "stairs", x: 400, y: 400 },
    { id: "ev-1", name: "エレベーター（1 階）", kind: "elevator", x: 300, y: 760 },
    { id: "ev-2", name: "エレベーター（2 階）", kind: "elevator", x: 300, y: 460 },
    { id: "cafe", name: "カフェ", kind: "shop", x: 900, y: 400 },
  ],
  ways: [
    { from: "station", to: "turn-1", kind: "walk", say: "駅コンコース口から入る" },
    { from: "turn-1", to: "stairs-1", kind: "walk" },
    { from: "stairs-1", to: "stairs-2", kind: "stairs", say: "階段を上る" },
    { from: "stairs-2", to: "cafe", kind: "walk", say: "右へ進むとカフェ" },
    { from: "turn-1", to: "ev-1", kind: "walk", say: "左のエレベーターへ" },
    { from: "ev-1", to: "ev-2", kind: "elevator", say: "エレベーターで 2 階へ" },
    { from: "ev-2", to: "cafe", kind: "walk", say: "まっすぐ進むとカフェ" },
  ],
};

describe("readFloor（zumen の道の網を読む）", () => {
  it("書けている網をそのまま読む", () => {
    const floor = readFloor(facility);
    expect(floor?.viewBox).toEqual([0, 0, 1200, 800]);
    expect(floor?.points).toHaveLength(7);
    expect(floor?.ways).toHaveLength(7);
  });

  it("**知らない版は読まない**（欄の意味が変わっていたら、黙って違う道を引くより止まるほうがよい）", () => {
    expect(readFloor({ ...facility, version: 2 })).toBeNull();
  });

  it("viewBox が無ければ読まない（図と線がずれても気づけない）", () => {
    expect(readFloor({ ...facility, viewBox: undefined })).toBeNull();
    expect(readFloor({ ...facility, viewBox: [0, 0, 0, 800] })).toBeNull();
  });

  it("壊れた点と、無い点を指す道は捨てて、残りは読む", () => {
    const floor = readFloor({
      ...facility,
      points: [...facility.points, { id: "bad", kind: "turn", x: "1" }],
      ways: [...facility.ways, { from: "cafe", to: "nowhere", kind: "walk" }],
    });
    expect(floor?.points).toHaveLength(7);
    expect(floor?.ways).toHaveLength(7);
  });

  it("土台の図のファイル名（明るい版・暗い版）を読む。無ければ null（置く側が属性で渡す）", () => {
    const floor = readFloor({ ...facility, image: { light: "plan.svg", dark: "plan-dark.svg" } });
    expect(floor?.image).toEqual({ light: "plan.svg", dark: "plan-dark.svg" });
    expect(readFloor(facility)?.image).toBeNull();
    // 片方だけなら、もう片方にも同じ図を使う（暗い版が無い施設でも、図は出す）
    expect(readFloor({ ...facility, image: { light: "plan.svg" } })?.image).toEqual({ light: "plan.svg", dark: "plan.svg" });
  });

  it("お手洗などの印（facility）を点に残す", () => {
    const floor = readFloor({
      ...facility,
      points: [...facility.points, { id: "toilet", name: "お手洗", kind: "shop", facility: "toilet", x: 1, y: 1 }],
    });
    expect(floor?.points.find((point) => point.id === "toilet")?.facility).toBe("toilet");
    expect(floor?.points.find((point) => point.id === "cafe")?.facility).toBe("");
  });

  it("**道の長さの測り方（weight）が直線距離でなければ読まない**（違う物差しで最短を選ぶと、別の道になる）", () => {
    expect(readFloor({ ...facility, weight: "euclidean" })).not.toBeNull();
    expect(readFloor({ ...facility, weight: "time" })).toBeNull();
  });

  it("道に番号の置き場所（badge）があれば読む。壊れていれば無いものとして扱う", () => {
    const floor = readFloor({
      ...facility,
      ways: [
        { from: "station", to: "turn-1", kind: "walk", say: "入る", badge: { x: 90, y: 680 } },
        { from: "turn-1", to: "stairs-1", kind: "walk", badge: { x: "1" } },
      ],
    });
    expect(floor?.ways[0]?.badge).toEqual({ x: 90, y: 680 });
    expect(floor?.ways[1]?.badge).toBeNull();
  });

  it("JSON でないものは読まない", () => {
    expect(readFloor(null)).toBeNull();
    expect(readFloor("{}")).toBeNull();
  });
});

describe("findFloorPath（入口からお店までの道を選ぶ）", () => {
  const floor = /** @type {NonNullable<ReturnType<typeof readFloor>>} */ (readFloor(facility));

  it("いちばん短い道を選ぶ（ここでは階段）", () => {
    const path = findFloorPath(floor, "station", "cafe");
    expect(path?.map((point) => point.id)).toEqual(["station", "turn-1", "stairs-1", "stairs-2", "cafe"]);
  });

  it("**段差なしを選ぶと、階段とエスカレーターを通らない**（車椅子・ベビーカー）", () => {
    const path = findFloorPath(floor, "station", "cafe", { stepFree: true });
    expect(path?.map((point) => point.id)).toEqual(["station", "turn-1", "ev-1", "ev-2", "cafe"]);
  });

  it("**道は向きのとおりにしかたどらない**（下りのエスカレーターを上らない）", () => {
    expect(findFloorPath(floor, "cafe", "station")).toBeNull();
  });

  it("無い点を指したら null", () => {
    expect(findFloorPath(floor, "station", "nowhere")).toBeNull();
  });

  it("**行き先に `@exit` を渡すと、いちばん近い非常口までの道を選ぶ**（非常口がいくつあっても 1 本）", () => {
    const withExits = readFloor({
      ...facility,
      points: [
        ...facility.points,
        { id: "exit-near", name: "非常口 A", kind: "exit", x: 950, y: 400 },
        { id: "exit-far", name: "非常口 B", kind: "exit", x: 100, y: 300 },
      ],
      ways: [
        ...facility.ways,
        { from: "cafe", to: "exit-near", kind: "walk", say: "カフェの奥の非常口 A へ" },
        { from: "cafe", to: "exit-far", kind: "walk", say: "左へ戻って非常口 B へ" },
      ],
    });
    if (withExits === null) throw new Error("網が読めない");
    expect(findFloorPath(withExits, "cafe", "@exit")?.map((point) => point.id)).toEqual(["cafe", "exit-near"]);
    expect(findFloorPath(withExits, "station", "@exit")?.at(-1)?.id).toBe("exit-near");
  });

  it("非常口が無い網、または非常口へ着けなければ、`@exit` は null", () => {
    expect(findFloorPath(floor, "station", "@exit")).toBeNull();
  });

  it("**駅の大きさ（点が 1 万）でも、待たせずに選ぶ**（大きな駅の道の網は点が数千から 1 万を超える）", () => {
    const big = readFloor(grid(100));
    if (big === null) throw new Error("格子の網が読めない");
    const started = performance.now();
    const path = findFloorPath(big, "0-0", "99-99");
    const spent = performance.now() - started;
    expect(path).toHaveLength(199);
    // 手元では 60〜90ms。直す前は 10 秒かかった。CI の機械の遅さを見込んで 1 秒で切る
    expect(spent).toBeLessThan(1000);
  });
});

/**
 * 縦横 size 個ずつの格子。隣どうしを両向きの道で結ぶ（点は size×size・道はおよそ 4×size×size）。
 *
 * @param {number} size
 */
function grid(size) {
  const points = [];
  const ways = [];
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      points.push({ id: `${row}-${column}`, name: "", kind: "turn", x: column * 10, y: row * 10 });
      if (column > 0) ways.push(...twoWay(`${row}-${column - 1}`, `${row}-${column}`));
      if (row > 0) ways.push(...twoWay(`${row - 1}-${column}`, `${row}-${column}`));
    }
  }
  return { version: 1, viewBox: [0, 0, size * 10, size * 10], points, ways };
}

/**
 * @param {string} a
 * @param {string} b
 */
function twoWay(a, b) {
  return [{ from: a, to: b, kind: "walk" }, { from: b, to: a, kind: "walk" }];
}

describe("floorSteps（番号の札と手順の文）", () => {
  const floor = /** @type {NonNullable<ReturnType<typeof readFloor>>} */ (readFloor(facility));

  it("`say` の付いた道の始まりに、1 から順に番号を振る", () => {
    const path = /** @type {NonNullable<ReturnType<typeof findFloorPath>>} */ (findFloorPath(floor, "station", "cafe"));
    expect(floorSteps(floor, path)).toEqual([
      { number: 1, text: "駅コンコース口から入る", arrive: "", x: 100, y: 700, way: { from: "station", to: "turn-1" } },
      // 上下の道には着く所を添える
      { number: 2, text: "階段を上る", arrive: "階段（2 階）", x: 400, y: 700, way: { from: "stairs-1", to: "stairs-2" } },
      { number: 3, text: "右へ進むとカフェ", arrive: "", x: 400, y: 400, way: { from: "stairs-2", to: "cafe" } },
    ]);
  });

  it("**道に番号の置き場所があれば、そこへ置く**（入口とすぐ先の点が近いと、番号が重なって読めない）", () => {
    const placed = /** @type {NonNullable<ReturnType<typeof readFloor>>} */ (
      readFloor({
        ...facility,
        ways: [{ ...facility.ways[0], badge: { x: 80, y: 660 } }, ...facility.ways.slice(1)],
      })
    );
    const path = /** @type {NonNullable<ReturnType<typeof findFloorPath>>} */ (findFloorPath(placed, "station", "cafe"));
    const [first, second] = floorSteps(placed, path);
    expect(first).toMatchObject({ number: 1, x: 80, y: 660 });
    // 置き場所の無い道は、これまでどおり始まりの点
    expect(second).toMatchObject({ number: 2, x: 400, y: 700 });
  });

  it("**同じ 2 点を階段とエレベーターの両方が結ぶとき、段差なしではエレベーターの文を出す**", () => {
    const both = /** @type {NonNullable<ReturnType<typeof readFloor>>} */ (
      readFloor({
        version: 1,
        viewBox: [0, 0, 100, 100],
        points: [
          { id: "a", kind: "entrance", x: 0, y: 0 },
          { id: "b", kind: "shop", x: 0, y: 50 },
        ],
        ways: [
          { from: "a", to: "b", kind: "stairs", say: "階段で 2 階へ" },
          { from: "a", to: "b", kind: "elevator", say: "エレベーターで 2 階へ" },
        ],
      })
    );
    const path = /** @type {NonNullable<ReturnType<typeof findFloorPath>>} */ (findFloorPath(both, "a", "b", { stepFree: true }));
    expect(floorSteps(both, path, { stepFree: true }).map((step) => step.text)).toEqual(["エレベーターで 2 階へ"]);
    expect(floorSteps(both, path).map((step) => step.text)).toEqual(["階段で 2 階へ"]);
  });

  it("`say` の無い道（ただ曲がるだけ）には番号を振らない", () => {
    const path = /** @type {NonNullable<ReturnType<typeof findFloorPath>>} */ (findFloorPath(floor, "station", "cafe", { stepFree: true }));
    expect(floorSteps(floor, path).map((step) => step.text)).toEqual([
      "駅コンコース口から入る",
      "左のエレベーターへ",
      "エレベーターで 2 階へ",
      "まっすぐ進むとカフェ",
    ]);
  });
});
