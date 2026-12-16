import { describe, expect, it } from "vitest";

import type { ApiManifest } from "../src/api.js";
import { pruneClass, renderEventTypes, withEventTypes } from "../src/types.js";

const emitted = [
  'import { createPanel } from "./panel.js";',
  "export declare class MmjX extends HTMLElement {",
  "    #private;",
  "    /** @type {any} */",
  "    owner: any;",
  "    /** 操作盤 */",
  "    panel: {",
  "        show: () => void;",
  "    } | null;",
  "    connectedCallback(): void;",
  "    get value(): string;",
  "    set value(input: string);",
  "    /**",
  "     * 好きな時点へ飛ぶ。",
  "     * @param {string} time",
  "     */",
  "    seek(time: string): void;",
  "    static observedAttributes: string[];",
  "}",
  "",
].join("\n");

describe("pruneClass", () => {
  it("一覧にある取り出し口と関数だけを残す（説明の JSDoc ごと）", () => {
    expect(pruneClass(emitted, new Set(["value", "seek"]))).toBe(
      [
        'import { createPanel } from "./panel.js";',
        "export declare class MmjX extends HTMLElement {",
        "    #private;",
        "    get value(): string;",
        "    set value(input: string);",
        "    /**",
        "     * 好きな時点へ飛ぶ。",
        "     * @param {string} time",
        "     */",
        "    seek(time: string): void;",
        "}",
        "",
      ].join("\n"),
    );
  });

  it("何行にもわたる型の欄も、まるごと落とす", () => {
    const pruned = pruneClass(emitted, new Set());
    expect(pruned).not.toContain("show: () => void;");
    expect(pruned).not.toContain("} | null;");
  });

  it("クラスの外は触らない", () => {
    const text = "export declare function readX(): void;\n";
    expect(pruneClass(text, new Set())).toBe(text);
  });
});

const manifest: ApiManifest = {
  elements: {
    "mmj-x": { class: "MmjX", properties: [], methods: [], events: ["mmj-x-ready", "mmj-x-visible"] },
  },
  events: {
    "mmj-x-ready": { description: "読み込んだ", detail: { frames: "number" } },
    "mmj-x-visible": { description: "見えた", detail: { ids: "string[]", "drawn?": "boolean" } },
  },
  modules: {},
};

describe("renderEventTypes", () => {
  const text = renderEventTypes(manifest);

  it("出来事ごとの detail の型を 1 つの対応表にする（? はそのまま省ける鍵）", () => {
    expect(text).toContain('  "mmj-x-ready": {\n    frames: number;\n  };');
    expect(text).toContain("    drawn?: boolean;");
  });

  it("addEventListener で detail の型が引けるよう、要素と document の出来事の表へ足す", () => {
    expect(text).toContain("interface HTMLElementEventMap extends MmjEvents {}");
    expect(text).toContain("interface DocumentEventMap extends MmjEvents {}");
    expect(text).toContain('  "mmj-x-ready": CustomEvent<MmjEventDetail["mmj-x-ready"]>;');
  });

  it("querySelector で部品の型が引けるよう、名前と組み立て方を結ぶ", () => {
    expect(text).toContain('import type { MmjX } from "./mmj-x.js";');
    expect(text).toContain('    "mmj-x": MmjX;');
  });

  it("説明を JSDoc にする（使う人のエディタに出る）", () => {
    expect(text).toContain('  /** 読み込んだ */\n  "mmj-x-ready": {');
  });
});

describe("withEventTypes", () => {
  it("入口の型に、出来事の型を書き出す 1 行を足す（足し済みなら足さない）", () => {
    const once = withEventTypes('export { MmjX };\n');
    expect(once).toBe('export { MmjX };\nexport type { MmjEvent, MmjEventDetail } from "./events.js";\n');
    expect(withEventTypes(once)).toBe(once);
  });
});
