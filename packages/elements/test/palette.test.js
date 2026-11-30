import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

import {
  ACCENT_ROLES,
  ROLE_LAYERS,
  applyPalette,
  readDeclaredAccent,
  readTheme,
  surfaceFor,
  isDarkColor,
  themeClassName,
} from "../src/palette.js";

/**
 * 実物の手書きスタイル。**作り物で試すと、役割名のずれに気づけない**
 * @param {string} name
 * @returns {any}
 */
function loadStyle(name) {
  return JSON.parse(readFileSync(new URL(`../../../styles/${name}.json`, import.meta.url), "utf8"));
}

describe("ROLE_LAYERS", () => {
  it("役割はすべて、実物のスタイルのレイヤを指している", () => {
    const style = loadStyle("modern-dark");
    const ids = new Set(style.layers.map((/** @type {any} */ l) => l.id));
    for (const [role, targets] of Object.entries(ROLE_LAYERS)) {
      for (const target of targets) {
        expect(ids.has(target.layer), `${role} -> ${target.layer}`).toBe(true);
      }
    }
  });

  it("指している paint プロパティが、実物に存在する", () => {
    const style = loadStyle("modern-dark");
    for (const [role, targets] of Object.entries(ROLE_LAYERS)) {
      for (const target of targets) {
        const layer = style.layers.find((/** @type {any} */ l) => l.id === target.layer);
        expect(layer.paint?.[target.prop], `${role} -> ${target.layer}.${target.prop}`).toBeTypeOf("string");
      }
    }
  });

  it("accent が当たる役割は ROLE_LAYERS に含まれる", () => {
    for (const role of ACCENT_ROLES) expect(ROLE_LAYERS).toHaveProperty(role);
  });
});

describe("applyPalette", () => {
  it("渡した色だけを当て、当てた数を返す", () => {
    const style = loadStyle("modern-dark");
    const result = applyPalette(style, { water: "#123456" });
    expect(result.applied).toBe(1);
    expect(result.style.layers.find((/** @type {any} */ l) => l.id === "water").paint["fill-color"]).toBe("#123456");
  });

  it("**元のスタイルを書き換えない**（不変・ECC coding-style）", () => {
    const style = loadStyle("modern-dark");
    const waterColor = () =>
      style.layers.find((/** @type {any} */ l) => l.id === "water").paint["fill-color"];
    const before = waterColor();
    applyPalette(style, { water: "#123456" });
    expect(waterColor()).toBe(before);
  });

  it("1 つの役割が複数のレイヤに当たる（halo は 4 つのラベル全部）", () => {
    const style = loadStyle("modern-dark");
    const result = applyPalette(style, { halo: "#000000" });
    expect(result.applied).toBe(ROLE_LAYERS.halo.length);
    expect(ROLE_LAYERS.halo.length).toBeGreaterThan(1);
  });

  it("halo reaches every label layer in the style (a label added later would keep the old halo)", () => {
    const style = loadStyle("modern-dark");
    const labels = style.layers
      .filter((/** @type {any} */ l) => l.type === "symbol" && l.layout?.["text-field"] !== undefined)
      .map((/** @type {any} */ l) => l.id);
    expect(ROLE_LAYERS.halo.map((t) => t.layer).sort()).toEqual([...labels].sort());
  });

  it("colours river names along the river the same as lake names (label-water covers both)", () => {
    expect(ROLE_LAYERS["label-water"].map((t) => t.layer)).toEqual(["label-water", "label-waterway"]);
  });

  it("知らない役割は無視して、当てた数に数えない", () => {
    const style = loadStyle("modern-dark");
    expect(applyPalette(style, { "no-such-role": "#fff" }).applied).toBe(0);
  });

  it("レイヤが無いスタイルには当たらない（applied 0 で呼び手が気づける）", () => {
    expect(applyPalette({ layers: [] }, { water: "#123456" }).applied).toBe(0);
  });

  it("6 枚すべてに同じ役割が当たる（構造が同じなので数も同じ）", () => {
    const names = ["modern-dark", "modern-light", "modern-ink", "modern-sand", "modern-neon", "modern-candy"];
    const counts = names.map((n) => applyPalette(loadStyle(n), { highway: "#123456", station: "#123456" }).applied);
    expect(new Set(counts).size).toBe(1);
    expect(counts[0]).toBeGreaterThan(0);
  });
});

describe("readTheme", () => {
  it("スタイルから枠の色を読む。**部品が色を持たないため**", () => {
    const theme = readTheme(loadStyle("modern-dark"));
    expect(theme.background).toBe("#1B1F24");
    expect(theme.text).toBe("#D8DCE1");
    expect(theme.border).toBe("#2E343B");
  });

  it("**明るいスタイルでは明るい色が返る**（light の上で暗い箱が浮いていた）", () => {
    const dark = readTheme(loadStyle("modern-dark"));
    const light = readTheme(loadStyle("modern-light"));
    expect(light.background).not.toBe(dark.background);
    expect(light.background).toBe("#EDF0F3");
  });

  /**
   * **吹き出しの背景に地色を使うと、明るい土台で箱が消える。**
   * 公開先で実測した（2026-09-21）: modern-light は地色も吹き出しも `#EDF0F3` で、
   * 枠線も `#FFFFFF`。**影だけで浮いている状態で、輪郭が見えなかった。**
   *
   * ラベルの縁取り（halo）は「地図に対して読める色」そのものなので、そこから取る。
   */
  it("**surface は地図に対して読める色**（ラベルの縁取りから取る）", () => {
    expect(readTheme(loadStyle("modern-dark")).surface).toBe("#111418");
    expect(readTheme(loadStyle("modern-light")).surface).toBe("#FFFFFF");
  });

  it("**明るい土台で、surface が地色と違う**（ここが同じだと箱が消える）", () => {
    for (const name of ["modern-light", "modern-sand", "modern-candy", "modern-dark", "modern-neon"]) {
      const theme = readTheme(loadStyle(name));
      expect(theme.surface, name).not.toBe(theme.background);
    }
  });

  it("surface と地色が同じスタイルでは、枠線が輪郭を持つ（modern-ink）", () => {
    const theme = readTheme(loadStyle("modern-ink"));
    expect(theme.surface).toBe(theme.background);
    expect(theme.border).not.toBe(theme.surface);
  });

  it("読めない値は null（**勝手に色を作らない**・baseline §11）", () => {
    const theme = readTheme({ layers: [] });
    expect(theme.background).toBeNull();
    expect(theme.surface).toBeNull();
    expect(theme.border).toBeNull();
  });

  it("式（配列）で書かれた paint は色として読まない", () => {
    const style = { layers: [{ id: "background", paint: { "background-color": ["interpolate"] } }] };
    expect(readTheme(style).background).toBeNull();
  });
});

/**
 * **地図の部品の絵記号（＋ − 方位）は、黒で描かれた画像として来る。**
 * 暗い面へ置き換えると黒同士で見えなくなるので、反転させるかどうかを決める必要がある。
 * **色を作る話ではない**（反転は変換であって、新しい指し値ではない）。
 */
describe("isDarkColor", () => {
  it("手書き 6 枚の地色を、明暗で正しく分ける", () => {
    // すべて styles/*.json にある地色。**ここで新しい色を作っていない**
    expect(isDarkColor("#1B1F24"), "modern-dark").toBe(true);
    expect(isDarkColor("#EDF0F3"), "modern-light").toBe(false);
    expect(isDarkColor("#FFFFFF"), "modern-ink").toBe(false);
  });

  it("3 桁の指定も読む（`#fff`）", () => {
    expect(isDarkColor("#fff")).toBe(false);
    expect(isDarkColor("#000")).toBe(true);
  });

  it("**読めない値は暗いと決めつけない。**決めつけると明るい地図で絵記号が消える", () => {
    expect(isDarkColor("rgb(0,0,0)")).toBe(false);
    expect(isDarkColor("")).toBe(false);
    expect(isDarkColor(null)).toBe(false);
  });

  it("**緑は青よりずっと明るく見える。**平均ではなく、見えかたの重みで測る", () => {
    // 同じ 0xC0 でも、緑は明るい側・青は暗い側（平均で測ると、どちらも同じ扱いになる）
    expect(isDarkColor("#00C000"), "緑").toBe(false);
    expect(isDarkColor("#0000C0"), "青").toBe(true);
  });
});

describe("themeClassName", () => {
  it("同じ色なら同じ名前（1 ページに同じ配色の地図が何枚あっても style は 1 つ）", () => {
    const colors = { background: "#1B1F24", text: "#D8DCE1", border: "#2E343B" };
    expect(themeClassName(colors)).toBe(themeClassName({ ...colors }));
  });

  it("**違う色なら違う名前。**ここが同じだと、6 枚のうち 1 枚の色が全部に効く", () => {
    expect(themeClassName({ background: "#000000", text: "#fff", border: "#111" })).not.toBe(
      themeClassName({ background: "#FFFFFF", text: "#000", border: "#eee" }),
    );
  });

  it("CSS のクラス名として使える文字だけを返す", () => {
    const name = themeClassName({ background: "#1B1F24", text: "#D8DCE1", border: "#2E343B" });
    expect(name).toMatch(/^mmj-popup-[a-z0-9]+$/);
  });

  /**
   * 吹き出しと地図の部品（帰属表示・縮尺）は、**同じ色を使うが別の CSS**。
   * 名前が同じだと `<style>` は片方しか入らず、**後から来たほうが当たらない**。
   */
  it("接頭辞を渡せる（吹き出しと地図の部品で名前を分けるため）", () => {
    const colors = { background: "#1B1F24", text: "#D8DCE1", border: "#2E343B" };
    expect(themeClassName(colors, "mmj-ctrl")).toMatch(/^mmj-ctrl-[a-z0-9]+$/);
  });

  it("**接頭辞が違えば名前も違う。**同じだと片方の style しか入らない", () => {
    const colors = { background: "#1B1F24", text: "#D8DCE1", border: "#2E343B" };
    expect(themeClassName(colors, "mmj-ctrl")).not.toBe(themeClassName(colors));
  });

  it("接頭辞を渡さなければ、これまでと同じ名前（**既存の呼び出しを変えない**）", () => {
    const colors = { background: "#1B1F24", text: "#D8DCE1", border: "#2E343B" };
    expect(themeClassName(colors, "mmj-popup")).toBe(themeClassName(colors));
  });
});

/**
 * 生成したスタイル（`pnpm palette -- --style`）は、**作った元の指し値を持っている**。
 * `accent` 属性を書かなくても、目印やまとまりがそのスタイルの色に揃うようにする。
 */
describe("readDeclaredAccent", () => {
  it("生成スタイルが持っている accent を読む", () => {
    const style = { metadata: { "mmj:anchors": { accent: "#0a5fff" } }, layers: [] };
    expect(readDeclaredAccent(style)).toBe("#0a5fff");
  });

  it("手書きの 6 枚には無いので null（**勝手に高速道路の色を使わない**）", () => {
    expect(readDeclaredAccent({ metadata: {}, layers: [] })).toBeNull();
    expect(readDeclaredAccent({ layers: [] })).toBeNull();
    expect(readDeclaredAccent(null)).toBeNull();
  });

  it("色でない値は読まない", () => {
    expect(readDeclaredAccent({ metadata: { "mmj:anchors": { accent: 12 } } })).toBeNull();
    expect(readDeclaredAccent({ metadata: { "mmj:anchors": "青" } })).toBeNull();
  });
});

/**
 * **面は地図より暗くしない。**
 *
 * 面の地色はスタイルのラベルの縁取り色を借りていたが、
 * **暗いスタイルではそれが地図より暗い**。対比 1.1 は枠の形が見えず、
 * 人からは「ふきだしがまっくろはわかりづらいな」と言われた（2026-09-30）。
 *
 * 数字はすべて配っている 6 枚からの実測。
 */
/** 相対輝度。**対比を数字で確かめるため**（面が地図と見分けられるか） */
const lum = (/** @type {string} */ hex) => {
  const n = Number.parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (c[0] ?? 0) + 0.7152 * (c[1] ?? 0) + 0.0722 * (c[2] ?? 0);
};

describe("surfaceFor", () => {
  /** modern-light / candy / sand は白い縁取りを持つ。**これまでどおり** */
  it("縁取りが地図より明るければ、そのまま使う", () => {
    expect(surfaceFor("#EDF0F3", "#10172A", "#FFFFFF")).toBe("#FFFFFF");
  });

  /** modern-dark: 地図 #1B1F24 に対し縁取りは #111418（対比 1.12） */
  it("縁取りが地図より暗ければ、地図の地色を文字の側へ寄せる", () => {
    expect(surfaceFor("#1B1F24", "#D8DCE1", "#111418")).toBe("#3d4146");
  });

  /** modern-neon: 地図 #0E1020 に対し縁取りは #0B0D18（対比 1.03） */
  it("暗いスタイルはどれも持ち上げる", () => {
    expect(surfaceFor("#0E1020", "#FFFFFF", "#0B0D18")).toBe("#393b48");
  });

  /** modern-ink: 地図も縁取りも #FFFFFF（対比 **1.00**）。**同じ色は明るいと読まない** */
  it("地図と同じ色なら持ち上げる", () => {
    expect(surfaceFor("#FFFFFF", "#000000", "#FFFFFF")).toBe("#d1d1d1");
  });

  it("持ち上げた面は、地図と見分けが付く（対比 1.5 以上）", () => {
    const lifted = surfaceFor("#1B1F24", "#D8DCE1", "#111418") ?? "";
    // 相対輝度で 1.5 倍以上離れていること（数字は上の表と揃える）
    const ratio = (lum(lifted) + 0.05) / (lum("#1B1F24") + 0.05);
    expect(ratio).toBeGreaterThan(1.5);
  });

  /** **決めつけない。**読めない値で勝手に色を作ると、地図と無関係の面が出る */
  it("地図の地色が読めなければ、候補をそのまま返す", () => {
    expect(surfaceFor(null, "#D8DCE1", "#111418")).toBe("#111418");
    expect(surfaceFor("rgb(1,2,3)", "#D8DCE1", "#111418")).toBe("#111418");
  });

  it("文字色が読めなければ、候補をそのまま返す", () => {
    expect(surfaceFor("#1B1F24", null, "#111418")).toBe("#111418");
  });

  it("どちらも無ければ null（**呼ぶ側の既定に任せる**）", () => {
    expect(surfaceFor(null, null, null)).toBeNull();
  });

  it("3 桁の指定も読む", () => {
    expect(surfaceFor("#000", "#fff", "#000")).toBe("#2e2e2e");
  });
});
