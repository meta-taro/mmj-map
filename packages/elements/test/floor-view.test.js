import { describe, expect, it } from "vitest";

import { NEAREST_EXIT, readFloor } from "../src/floor-route.js";
import {
  EXIT_NOTICE,
  FIT_SCALE,
  MAX_SCALE,
  SEARCH_FROM,
  choiceList,
  fitRoute,
  floorChoices,
  floorImageUrl,
  panBy,
  routeArrows,
  routeLine,
  routeTitle,
  spreadBadges,
  zoomAt,
} from "../src/floor-view.js";

const floorJson = {
  version: 1,
  viewBox: [0, 0, 1200, 800],
  image: { light: "plan.svg", dark: "plan-dark.svg" },
  points: [
    { id: "station", name: "駅口", kind: "entrance", x: 100, y: 700 },
    { id: "parking", name: "駐車場口", kind: "entrance", x: 100, y: 100 },
    { id: "turn", name: "", kind: "turn", x: 400, y: 700 },
    { id: "ev", name: "エレベーター", kind: "elevator", x: 400, y: 400 },
    { id: "cafe", name: "カフェ", kind: "shop", x: 900, y: 400 },
    { id: "toilet", name: "お手洗", kind: "shop", facility: "toilet", x: 900, y: 600 },
  ],
  ways: [],
};

const floor = /** @type {NonNullable<ReturnType<typeof readFloor>>} */ (readFloor(floorJson));

describe("floorChoices（出発と行き先の選択肢）", () => {
  it("出発は入口、行き先はお店とお手洗。曲がり角やエレベーターは選ばせない", () => {
    const { starts, goals } = floorChoices(floor);
    expect(starts.map((point) => point.id)).toEqual(["station", "parking"]);
    expect(goals.map((point) => point.id)).toEqual(["cafe", "toilet"]);
  });

  it("**非常口のある網では、行き先の先頭に「近い非常口」を置き、出発にお店も並べる**（非常のときは館内の居場所から逃げる）", () => {
    const withExit = /** @type {NonNullable<ReturnType<typeof readFloor>>} */ (
      readFloor({ ...floorJson, points: [...floorJson.points, { id: "exit-a", name: "非常口 A", kind: "exit", x: 1100, y: 400 }] })
    );
    const { starts, goals } = floorChoices(withExit);
    expect(starts.map((point) => point.id)).toEqual(["station", "parking", "cafe", "toilet"]);
    expect(goals.map((point) => [point.id, point.name])).toEqual([
      [NEAREST_EXIT, "近い非常口"],
      ["cafe", "カフェ"],
      ["toilet", "お手洗"],
    ]);
  });

  it("非常口への道を出すときの注意の文（MMJ は火や煙で通れない道を知らない）", () => {
    expect(EXIT_NOTICE).toBe("非常のときは、施設の放送と係員の指示に従ってください。");
  });
});

/**
 * @param {string} id
 * @param {string} name
 */
const spot = (id, name) => ({ id, name, kind: "shop", facility: "", x: 0, y: 0, lng: null, lat: null });

describe("choiceList（行き先が多い施設で、探して選ぶ）", () => {
  const shops = [spot("a", "カフェ ミモザ"), spot("b", "ＡＢＣ書店"), spot("c", "くすりの店"), spot("d", "")];

  it("探す欄を出すのは、選択肢が多いときだけ（少なければ箱を開けば全部見える）", () => {
    expect(SEARCH_FROM).toBe(12);
  });

  it("何も打っていなければ、全部を網の順に並べる", () => {
    const list = choiceList(shops, "", "a");
    expect(list.options.map((option) => option.value)).toEqual(["a", "b", "c", "d"]);
    expect(list.heading).toBeNull();
  });

  it("名前の一部で絞る。**全角と半角・大文字と小文字・カタカナとひらがなを区別しない**", () => {
    expect(choiceList(shops, "abc", "b").options.map((option) => option.value)).toEqual(["b"]);
    expect(choiceList(shops, "かふぇ", "a").options.map((option) => option.value)).toEqual(["a"]);
    expect(choiceList(shops, "クスリ", "c").options.map((option) => option.value)).toEqual(["c"]);
  });

  it("名前の無い点は、id で見せて id で探せる", () => {
    const list = choiceList(shops, "d", "d");
    expect(list.options).toEqual([{ value: "d", label: "d" }]);
  });

  it("**いま選んでいるものが絞った中に無ければ、先頭に件数の行を置く**（1 件だけでも、選び直せば選んだことになる）", () => {
    const list = choiceList(shops, "abc", "a");
    expect(list.heading).toBe("1 件");
    expect(list.options.map((option) => option.value)).toEqual(["b"]);
  });

  it("1 件も無ければ、そう出す", () => {
    expect(choiceList(shops, "ラーメン", "a")).toEqual({ heading: "見つかりません", options: [] });
  });

  it("前後と間の空白は無視する", () => {
    expect(choiceList(shops, "  カフェ　ミモザ ", "b").options.map((option) => option.value)).toEqual(["a"]);
  });
});

describe("routeLine（線の座標）", () => {
  it("点を順につなぐ。小数は 1 桁に丸める（図の単位なので、それ以上は見えない）", () => {
    expect(routeLine([{ x: 1.234, y: 2 }, { x: 3, y: 4.56 }])).toBe("1.2,2 3,4.6");
  });
});

describe("routeArrows（進む向きの矢印）", () => {
  it("区間の真ん中に、進む向きの角度で置く", () => {
    const arrows = routeArrows([{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 200 }], 10);
    expect(arrows).toEqual([
      { x: 100, y: 0, angle: 0 },
      { x: 200, y: 100, angle: 90 },
    ]);
  });

  it("**矢印より短い区間には置かない**（曲がり角の細かい点ごとに矢印が詰まる）", () => {
    expect(routeArrows([{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 300, y: 0 }], 10)).toEqual([{ x: 160, y: 0, angle: 0 }]);
  });
});

describe("floorImageUrl（土台の図の場所）", () => {
  it("網の置き場所から見た相対の名前を、網の URL を基に解く", () => {
    expect(floorImageUrl(floor, "https://example.test/456/net.json", false)).toBe("https://example.test/456/plan.svg");
    expect(floorImageUrl(floor, "https://example.test/456/net.json", true)).toBe("https://example.test/456/plan-dark.svg");
  });

  it("日本語のファイル名も解ける", () => {
    const named = { ...floor, image: { light: "案内図.svg", dark: "案内図-dark.svg" } };
    expect(floorImageUrl(named, "https://example.test/a/net.json", false)).toBe("https://example.test/a/%E6%A1%88%E5%86%85%E5%9B%B3.svg");
  });

  it("網に図の名前が無ければ null（置く側が属性で渡す）", () => {
    expect(floorImageUrl({ ...floor, image: null }, "https://example.test/net.json", false)).toBeNull();
  });
});

describe("routeTitle（図の読み上げと、見出しの文）", () => {
  it("どこからどこまでか。段差なしならそう書く", () => {
    expect(routeTitle("駅口", "カフェ", false)).toBe("駅口からカフェまでの道順");
    expect(routeTitle("駅口", "カフェ", true)).toBe("駅口からカフェまでの道順（段差なし）");
  });
});

describe("zoomAt / panBy（図を広げる・動かす）", () => {
  const box = { width: 400, height: 300 };
  const start = { scale: 1, x: 0, y: 0 };

  it("押した点を動かさずに広げる", () => {
    const view = zoomAt(start, 2, { x: 100, y: 100 }, box);
    expect(view).toEqual({ scale: 2, x: -100, y: -100 });
    // 押した点（100,100）は、広げた後も同じ場所に映る
    expect(view.x + 100 * view.scale).toBe(100);
  });

  it("**元より小さくはしない**（図の外の余白を見せても意味がない）。広げるのは上限まで", () => {
    expect(zoomAt(start, 0.5, { x: 0, y: 0 }, box).scale).toBe(1);
    expect(zoomAt(start, 100, { x: 0, y: 0 }, box).scale).toBe(MAX_SCALE);
  });

  it("**図の端より外へは動かさない**（白い所だけが映って、図を見失う）", () => {
    const wide = zoomAt(start, 2, { x: 0, y: 0 }, box);
    expect(panBy(wide, 500, 500, box)).toEqual({ scale: 2, x: 0, y: 0 });
    expect(panBy(wide, -5000, -5000, box)).toEqual({ scale: 2, x: -400, y: -300 });
  });

  it("元の大きさでは動かない", () => {
    expect(panBy(start, 50, 50, box)).toEqual(start);
  });
});

describe("fitRoute（狭い枠では、はじめから道のまわりを広げて見せる）", () => {
  // 図は 1000x500 の単位。枠は 400x200 px（1 単位 = 0.4px）
  const box = { width: 400, height: 200 };
  const viewBox = /** @type {[number, number, number, number]} */ ([0, 0, 1000, 500]);

  it("**道の真ん中を枠の真ん中へ寄せ、道が枠に収まる倍率にする**", () => {
    const view = fitRoute([{ x: 400, y: 200 }, { x: 500, y: 300 }], box, viewBox);
    expect(view.scale).toBe(FIT_SCALE);
    // 道の真ん中（450,250 → 枠の中で 180,100 px）が、広げた後に枠の真ん中（200,100）へ来る
    expect(view.x + 450 * 0.4 * view.scale).toBeCloseTo(200);
    expect(view.y + 250 * 0.4 * view.scale).toBeCloseTo(100);
  });

  it("**広げすぎない**（どの階のどこかが分からなくなる）。上限は FIT_SCALE", () => {
    expect(fitRoute([{ x: 450, y: 250 }, { x: 451, y: 251 }], box, viewBox).scale).toBe(FIT_SCALE);
  });

  it("道が図いっぱいに広がっていれば、元の大きさのまま", () => {
    expect(fitRoute([{ x: 0, y: 0 }, { x: 1000, y: 500 }], box, viewBox)).toEqual({ scale: 1, x: 0, y: 0 });
  });

  it("図の端の道でも、図の外の余白は見せない", () => {
    const view = fitRoute([{ x: 0, y: 0 }, { x: 50, y: 50 }], box, viewBox);
    expect(view).toMatchObject({ x: 0, y: 0 });
  });
});

/**
 * いちばん近い 2 つの札の間。
 *
 * @param {{ x: number, y: number }[]} spots
 */
function closest(spots) {
  return Math.min(...spots.flatMap((a, i) => spots.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
}

describe("spreadBadges（番号の札を重ならないように置く）", () => {

  it("離れている札は、置き場所を変えない", () => {
    const spots = [{ x: 0, y: 0 }, { x: 100, y: 0 }];
    expect(spreadBadges(spots, 25)).toEqual(spots);
  });

  it("**近すぎる札は、間を空けて置き直す**（縮めた図で ①②③ が 1 つに重なって読めなかった）", () => {
    const spots = [{ x: 382, y: 1262 }, { x: 432, y: 1263 }, { x: 448, y: 1214 }];
    const placed = spreadBadges(spots, 140);
    expect(closest(placed)).toBeGreaterThanOrEqual(140 - 0.01);
    // 先の番号ほど元の場所に残す（1 番は動かさない）
    expect(placed[0]).toEqual(spots[0]);
  });

  it("同じ場所に重なった札も分ける", () => {
    const placed = spreadBadges([{ x: 10, y: 10 }, { x: 10, y: 10 }, { x: 10, y: 10 }], 20);
    expect(closest(placed)).toBeGreaterThanOrEqual(20 - 0.01);
  });

  it("渡した札の並びは書き換えない", () => {
    const spots = [{ x: 0, y: 0 }, { x: 1, y: 0 }];
    spreadBadges(spots, 20);
    expect(spots).toEqual([{ x: 0, y: 0 }, { x: 1, y: 0 }]);
  });
});
