import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

import { RAIL_LINES, applyRailColors, railColorExpression, readRailColors } from "../src/rail-colors.js";

/**
 * 鉄道の路線色は**写すもの**で、作るものではない。
 *
 * タイルの鉄道には色の属性が無い（上流が落としている）。名前（`name:ja`）だけがある。
 * だから「名前 → 事業者が決めた色」の表を 1 か所に持ち、読み込んだあとに
 * `rail` の `line-color` を差し替える。**6 枚のスタイルは触らない**（`lang.js` と同じ）。
 */
/** @param {string} name @returns {any} */
function loadStyle(name) {
  return JSON.parse(readFileSync(new URL(`../../../styles/${name}.json`, import.meta.url), "utf8"));
}

/** @param {any} style @returns {any} */
function railLayer(style) {
  return style.layers.find((/** @type {any} */ l) => l.id === "rail");
}

/** @param {any} style @returns {any} */
function hatchLayer(style) {
  return style.layers.find((/** @type {any} */ l) => l.id === "rail-hatch");
}

const SAMPLE = [
  { match: "Osaka Metro御堂筋線", color: "#E5171F" },
  { match: "大阪環状線", color: "#F1592A" },
];

describe("readRailColors", () => {
  it("is on only when the attribute is present (the colours change how every map looks, so it is opt-in)", () => {
    expect(readRailColors(null)).toBe(false);
    expect(readRailColors("")).toBe(true);
    expect(readRailColors("rail-colors")).toBe(true);
  });
});

describe("railColorExpression", () => {
  it("picks the colour by a part of name:ja and falls back to the style's own colour", () => {
    expect(railColorExpression(SAMPLE, "#5A6470")).toEqual([
      "case",
      ["in", "Osaka Metro御堂筋線", ["coalesce", ["get", "name:ja"], ""]],
      "#E5171F",
      ["in", "大阪環状線", ["coalesce", ["get", "name:ja"], ""]],
      "#F1592A",
      "#5A6470",
    ]);
  });

  it("keeps an expression fallback as it is (a palette can make line-color an expression)", () => {
    const fallback = ["interpolate", ["linear"], ["zoom"], 11, "#111111", 15, "#222222"];
    expect(/** @type {unknown[]} */ (railColorExpression(SAMPLE, fallback)).at(-1)).toEqual(fallback);
  });

  it("reads another name key when the line says so (overseas lines have no name:ja)", () => {
    const lines = [{ match: "捷運板南線", color: "#0070BD", key: "name" }, ...SAMPLE];
    expect(/** @type {unknown[]} */ (railColorExpression(lines, "#5A6470")).slice(1, 3)).toEqual([
      ["in", "捷運板南線", ["coalesce", ["get", "name"], ""]],
      "#0070BD",
    ]);
  });

  it("matches the whole name when the line says so (「1호선」 is also part of 「인천 도시철도 1호선」)", () => {
    const lines = [{ match: "1호선", color: "#052F93", key: "name", exact: true }];
    expect(/** @type {unknown[]} */ (railColorExpression(lines, "#5A6470")).slice(1, 3)).toEqual([
      ["==", ["coalesce", ["get", "name"], ""], "1호선"],
      "#052F93",
    ]);
  });

  it("returns the fallback alone when the table is empty", () => {
    expect(railColorExpression([], "#5A6470")).toBe("#5A6470");
  });
});

describe("applyRailColors", () => {
  it("rewrites only the rail layer's line-color, in all six styles", () => {
    for (const name of ["modern-dark", "modern-light", "modern-ink", "modern-sand", "modern-neon", "modern-candy"]) {
      const style = loadStyle(name);
      const before = railLayer(style).paint["line-color"];
      const result = applyRailColors(style, SAMPLE);

      expect(result.applied).toBe(1);
      expect(railLayer(result.style).paint["line-color"]).toEqual(railColorExpression(SAMPLE, before));
      // 線路の点線（rail-hatch）は残す。色の上に枕木の模様が乗る
      expect(hatchLayer(result.style)).toEqual(hatchLayer(style));
    }
  });

  it("does not modify the style it was given", () => {
    const style = loadStyle("modern-dark");
    const snapshot = JSON.stringify(style);
    applyRailColors(style, SAMPLE);
    expect(JSON.stringify(style)).toBe(snapshot);
  });

  it("reports 0 when the style has no rail layer, so the caller can say so instead of drawing grey lines", () => {
    expect(applyRailColors({ layers: [{ id: "water", type: "fill" }] }, SAMPLE).applied).toBe(0);
  });
});

describe("RAIL_LINES", () => {
  it("has a colour, a matching name and a source for every line", () => {
    expect(RAIL_LINES.length).toBeGreaterThan(0);
    for (const line of RAIL_LINES) {
      expect(line.color).toMatch(/^#[0-9A-F]{6}$/);
      expect(line.match.length).toBeGreaterThan(1);
      // http も許す。ソウル交通公社のデータは http でしか出ていない
      expect(line.source).toMatch(/^https?:\/\//);
    }
  });

  it("does not list a name that is shared with lines elsewhere (東海道本線 runs through Tokyo too)", () => {
    const ambiguous = ["東海道本線", "東海道線", "東西線", "中央線", "本線", "新幹線"];
    for (const line of RAIL_LINES) expect(ambiguous).not.toContain(line.match);
  });

  it("leaves lines it does not know grey (names counted in the Osaka tiles, 2026-11-30)", () => {
    const unknown = [
      "大阪環状線",
      "JR大和路線(関西本線)",
      "JR東西線",
      "東海道本線",
      "JR東海道線",
      "片町線",
      "JRおおさか東線",
      "京阪電気鉄道京阪本線",
      "阪神電気鉄道本線",
      "阪神電気鉄道なんば線",
      "東海道新幹線",
      "梅田貨物線",
    ];
    for (const name of unknown) {
      expect(RAIL_LINES.filter((line) => name.includes(line.match)).map((line) => line.match), name).toEqual([]);
    }
  });

  it("colours the names as they are written in the tiles", () => {
    const known = {
      "Osaka Metro御堂筋線": "#DB260A",
      阪急電鉄京都線: "#03AF7A",
      近畿日本鉄道大阪線: "#2E89D9",
      近畿日本鉄道南大阪線: "#008446",
      "南海電気鉄道汐見橋線（高野線）": "#04873E",
    };
    for (const [name, color] of Object.entries(known)) {
      expect(RAIL_LINES.find((line) => name.includes(line.match))?.color, name).toBe(color);
    }
  });

  it("does not let one entry swallow a later one (the first match wins)", () => {
    RAIL_LINES.forEach((line, i) => {
      // 名前全体で当てる行は、長い名前を飲み込まない
      if (line.exact === true) return;
      for (const later of RAIL_LINES.slice(i + 1)) {
        if ((later.key ?? "name:ja") !== (line.key ?? "name:ja")) continue;
        expect(later.match.includes(line.match), `${line.match} → ${later.match}`).toBe(false);
      }
    });
  });
});

/**
 * `railColorExpression` と同じ規則で、タイルの 1 本の線に付く色を引く（無ければ undefined＝スタイルの色）。
 * @param {Record<string, string>} props
 */
function colourOf(props) {
  return RAIL_LINES.find((line) => {
    const name = props[line.key ?? "name:ja"] ?? "";
    return line.exact === true ? name === line.match : name.includes(line.match);
  })?.color;
}

describe("RAIL_LINES overseas (names counted in the region tiles, 2026-12-01)", () => {
  it("colours the lines as their names are written in the tiles", () => {
    const known = {
      捷運板南線: "#0070BD",
      板南線: "#0070BD",
      捷運淡水信義線: "#E4002C",
      捷運文湖線: "#C48D32",
      上海地铁1号线: "#E3002B",
      上海地铁10号线: "#C6AFD4",
      上海地铁18号线: "#C09453",
      "Circle Line (CC)": "#FF9E18",
      "East-West Line": "#00953B",
      "Thomson–East Coast Line": "#9D5918",
      "1호선": "#052F93",
      "서울 지하철 1호선": "#052F93",
      "9호선": "#A86809",
      "Đường sắt đô thị 2A Hà Nội (Phân đoạn Cát Linh - Hà Đông)": "#39C388",
      "Đường sắt đô thị 3 Hà Nội (phân đoạn Nhổn - Ga Hà Nội)": "#E70808",
    };
    for (const [name, color] of Object.entries(known)) expect(colourOf({ name }), name).toBe(color);
  });

  it("leaves lines grey when no operator publishes a colour, or the name belongs to another city", () => {
    const unknown = [
      "인천 도시철도 1호선",
      "인천 도시철도 2호선",
      "3호선 - 4호선 연결선로",
      "우이신설선",
      "上海地铁3/4号线",
      "桃園機場捷運",
      // 車庫への引き込み線は線の名前を持たないので、灰色のまま
      "Nhánh ra vào Depot Nhổn",
      "Đường sắt Hà Nội - Lào Cai",
      "Đường sắt đô thị số 1 Thành phố Hồ Chí Minh (Phân đoạn Bến Thành - Suối Tiên)",
      "Sentosa Express",
      "Northeast Corridor",
      "LIRR Main Line",
    ];
    for (const name of unknown) expect(colourOf({ name }), name).toBeUndefined();
  });

  it("colours New York subway trunk lines by the colour of the services that run on them (MTA's own rule)", () => {
    const known = {
      "IND Eighth Avenue Line": "#0062CF",
      "IND Fulton Street Line": "#0062CF",
      "IND Sixth Avenue Line": "#EB6800",
      "IND 63rd Street Line": "#EB6800",
      "BMT Myrtle Avenue Line": "#EB6800",
      "IND Crosstown Line": "#799534",
      "BMT Nassau Street Line": "#8E5C33",
      "BMT Canarsie Line": "#7C858C",
      "IRT 42nd Street Line": "#7C858C",
      "BMT Broadway Line": "#F6BC26",
      "IND Second Avenue Line": "#F6BC26",
      "IRT Broadway–Seventh Avenue Line": "#D82233",
      "IRT Lenox Avenue Line": "#D82233",
      "IRT Lexington Avenue Line": "#009952",
      "IRT Pelham Line": "#009952",
      "IRT Flushing Line": "#9A38A1",
      "IRT Flushing Line (extension)": "#9A38A1",
    };
    for (const [name, color] of Object.entries(known)) expect(colourOf({ name }), name).toBe(color);
  });

  it("leaves New York lines grey when services of different colours share the track", () => {
    const shared = [
      "IND Queens Boulevard Line",
      "BMT Brighton Line",
      "BMT Fourth Avenue Line",
      "IND Culver Line",
      "IRT Eastern Parkway Line",
      "IRT White Plains Road Line",
      "IRT 42nd Street Line - IRT Lexington Avenue Line connection",
      "PATH",
    ];
    for (const name of shared) expect(colourOf({ name }), name).toBeUndefined();
  });

  it("does not colour Osaka lines with an overseas entry (Japanese tiles carry name too)", () => {
    for (const name of ["大阪環状線", "Osaka Metro中央線", "JR東西線", "京阪電気鉄道京阪本線"]) {
      expect(RAIL_LINES.filter((l) => l.key === "name" && name.includes(l.match)).map((l) => l.match), name).toEqual([]);
    }
  });
});
