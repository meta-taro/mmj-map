import { describe, expect, it } from "vitest";

import { compareApi, eventsInSource, exportsInSource, membersInSource, objectShape, renderApi, type ApiManifest } from "../src/api.js";

describe("objectShape", () => {
  it("上の段の鍵だけを拾う（中の入れ子は拾わない）", () => {
    expect(objectShape("{ ids, total: list.length, source: spec?.id ?? null, at: { x: 1 } }")).toEqual({
      keys: ["at", "ids", "source", "total"],
      open: false,
    });
  });

  it("広げた値（...）があれば、鍵が全部は見えないと返す", () => {
    expect(objectShape("{ ...trackSpan(track), points: track.coords.length }")).toEqual({ keys: ["points"], open: true });
  });

  it("文字列の中のカンマやかっこで切らない", () => {
    expect(objectShape('{ label: "a, b", text: `x ${"}"}`, id: f("(") }')).toEqual({ keys: ["id", "label", "text"], open: false });
  });
});

describe("eventsInSource", () => {
  it("CustomEvent の中に書いた detail を読む", () => {
    const text = 'this.dispatchEvent(new CustomEvent("mmj-time", { bubbles: true, detail: { time: wanted, playing: this.playing } }));';
    expect(eventsInSource(text)).toEqual([{ name: "mmj-time", shape: { keys: ["playing", "time"], open: false } }]);
  });

  it("detail を変数で渡していれば、直前の const detail = { … } を読む", () => {
    const text = [
      "const detail = { steps, meters: walk.meters };",
      'this.dispatchEvent(new CustomEvent("mmj-route-ready", { bubbles: true, detail }));',
    ].join("\n");
    expect(eventsInSource(text)).toEqual([{ name: "mmj-route-ready", shape: { keys: ["meters", "steps"], open: false } }]);
  });

  it("#announce で出すものも拾う。mmj- で始まらない名前は出来事ではない", () => {
    const text = ['this.#announce("mmj-visible", { ids, total });', 'this.#announce("load");'].join("\n");
    expect(eventsInSource(text)).toEqual([{ name: "mmj-visible", shape: { keys: ["ids", "total"], open: false } }]);
  });

  it("よそから受け取った detail は形が見えない（null）", () => {
    const text = 'onSearch: (detail) => this.#announce("mmj-poi-search", detail),';
    expect(eventsInSource(text)).toEqual([{ name: "mmj-poi-search", shape: null }]);
  });

  it("名前を変数で渡す出し口そのものは数えない", () => {
    expect(eventsInSource("this.dispatchEvent(new CustomEvent(name, { bubbles: true, detail }));")).toEqual([]);
  });
});

describe("membersInSource", () => {
  const text = [
    "export class MmjX extends HTMLElement {",
    "  static observedAttributes = [\"a\"];",
    "  map = null;",
    "  connectedCallback() {}",
    "  get value() {",
    "    return 1;",
    "  }",
    "  set value(input) {}",
    "  play() {}",
    "  async load() {}",
    "  #draw() {}",
    "}",
  ].join("\n");

  it("公開の関数・取り出し口・欄を分けて拾う。生まれ死にの呼び口と # は拾わない", () => {
    expect(membersInSource(text)).toEqual({ methods: ["load", "play"], accessors: ["value"], fields: ["map"] });
  });
});

describe("exportsInSource", () => {
  it("export function / const / class と、export { a, b as c } を拾う", () => {
    const text = [
      "export function readTrack() {}",
      "export async function load() {}",
      "export const SPEEDS = [];",
      "export class MmjMap {}",
      "export { MmjChart, needle as drawNeedle };",
      "function hidden() {}",
    ].join("\n");
    expect(exportsInSource(text)).toEqual(["MmjChart", "MmjMap", "SPEEDS", "drawNeedle", "load", "readTrack"]);
  });
});

const manifest: ApiManifest = {
  elements: {
    "mmj-x": { class: "MmjX", properties: ["value"], methods: ["play"], events: ["mmj-x-ready"] },
  },
  events: {
    "mmj-x-ready": { description: "読み込んだ", detail: { frames: "number", "drawn?": "boolean" } },
  },
  modules: { "@mmj-map/elements/x": ["readX"] },
};

const matching = {
  elements: {
    "mmj-x": {
      events: [{ name: "mmj-x-ready", shape: { keys: ["frames"], open: false } }],
      members: { methods: ["play"], accessors: ["value"], fields: [] as string[] },
    },
  } as Record<string, { events: { name: string; shape: { keys: string[]; open: boolean } | null }[]; members: { methods: string[]; accessors: string[]; fields: string[] } }>,
  modules: { "@mmj-map/elements/x": ["readX"] } as Record<string, string[]>,
  defined: { "mmj-x": "MmjX" } as Record<string, string>,
  indexExports: ["MmjX"],
};

describe("compareApi", () => {
  it("一覧とソースが合っていれば、指摘なし", () => {
    expect(compareApi(manifest, matching)).toEqual([]);
  });

  it("ソースが出しているのに一覧に無い出来事を咎める", () => {
    const found = structuredClone(matching);
    found.elements["mmj-x"]!.events.push({ name: "mmj-x-frame", shape: null });
    expect(compareApi(manifest, found)).toEqual(["mmj-x が出す出来事 mmj-x-frame が api.json にありません"]);
  });

  it("一覧にあるのにソースが出していない出来事を咎める", () => {
    const found = structuredClone(matching);
    found.elements["mmj-x"]!.events = [];
    expect(compareApi(manifest, found)).toEqual(["api.json の mmj-x は mmj-x-ready を出すとありますが、ソースは出していません"]);
  });

  it("detail の鍵が食い違えば咎める（? の付いた鍵は無くてもよい）", () => {
    const found = structuredClone(matching);
    found.elements["mmj-x"]!.events = [{ name: "mmj-x-ready", shape: { keys: ["count"], open: false } }];
    expect(compareApi(manifest, found)).toEqual([
      "mmj-x の mmj-x-ready の detail.count が api.json にありません",
      "api.json の mmj-x-ready の detail.frames を、mmj-x は渡していません",
    ]);
  });

  it("広げた値のある detail は、見えている鍵だけを照らす", () => {
    const found = structuredClone(matching);
    found.elements["mmj-x"]!.events = [{ name: "mmj-x-ready", shape: { keys: [], open: true } }];
    expect(compareApi(manifest, found)).toEqual([]);
  });

  it("公開の関数・取り出し口の食い違いを両向きで咎める", () => {
    const found = structuredClone(matching);
    found.elements["mmj-x"]!.members = { methods: ["pause"], accessors: [], fields: [] };
    expect(compareApi(manifest, found)).toEqual([
      "mmj-x の関数 pause が api.json にありません",
      "api.json の mmj-x.play() がソースにありません",
      "api.json の mmj-x.value がソースにありません",
    ]);
  });

  it("入口が書き出している名前の食い違いを両向きで咎める", () => {
    const found = structuredClone(matching);
    found.modules["@mmj-map/elements/x"] = ["readY"];
    expect(compareApi(manifest, found)).toEqual([
      "@mmj-map/elements/x が書き出す readY が api.json にありません",
      "api.json の @mmj-map/elements/x の readX を、ソースは書き出していません",
    ]);
  });

  it("定義した部品の組み立て方（class）を index.js から書き出していなければ咎める", () => {
    const found = structuredClone(matching);
    found.indexExports = [];
    expect(compareApi(manifest, found)).toEqual(["mmj-x の MmjX を index.js から書き出していません（型でも引けなくなります）"]);
  });

  it("一覧に無い部品を定義していれば咎める", () => {
    const found = structuredClone(matching);
    found.defined["mmj-y"] = "MmjY";
    found.indexExports.push("MmjY");
    expect(compareApi(manifest, found)).toEqual(["部品 mmj-y が api.json にありません"]);
  });
});

describe("renderApi", () => {
  it("出来事・関数・入口を表にする", () => {
    const text = renderApi(manifest);
    expect(text).toContain("| `mmj-x-ready` | `mmj-x` | 読み込んだ | `frames: number`<br>`drawn?: boolean` |");
    expect(text).toContain("| `mmj-x` | `value` | `play()` |");
    expect(text).toContain("| `@mmj-map/elements/x` | `readX` |");
  });

  it("型の | で表のセルを切らない（\\| にする）", () => {
    const text = renderApi({
      elements: { "mmj-x": { class: "MmjX", properties: [], methods: [], events: ["mmj-x-error"] } },
      events: { "mmj-x-error": { description: "失敗した", detail: { id: "string | null" } } },
      modules: {},
    });
    expect(text).toContain("| `mmj-x-error` | `mmj-x` | 失敗した | `id: string \\| null` |");
  });
});
