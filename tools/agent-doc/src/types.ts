/**
 * **部品の側で配る型**（`packages/elements/types/`）を整える。
 *
 * 型の元は 2 つ:
 *
 * - **ソースの JSDoc** — `tsc` が書き出す（関数の引数と戻り値、部品の関数）
 * - **公開の口の一覧（`api.json`）** — 出来事の `detail` の型。JSDoc には書けない
 *   （`dispatchEvent` に渡した値の形を、受ける側の `addEventListener` へ結ぶ手段が無い）
 *
 * `tsc` は部品の中の値（`timer`・`panel` など）まで公開のように書き出す。
 * **型に出たものは、使う人には約束に見える。**だから一覧にあるものだけを残す。
 *
 * ここは文字を受けて文字を返す純粋関数。ファイルと `tsc` に触るのは `cli.ts`。
 */
import type { ApiManifest } from "./api.js";

/** 型の中に残すもの。`#private` は「外から見えない値がある」印で、外すと型の同一性が変わる */
const ALWAYS_KEEP = new Set(["#private"]);

/** 欄・関数の名前（`static` や `get` を外したもの）。`tsc` はクラスの上の段を字下げ 4 つで書く */
function memberName(line: string): string | null {
  const match = /^ {4}(?:static |readonly |get |set )*(#?[A-Za-z_$][\w$]*)/.exec(line);
  return match ? match[1]! : null;
}

/** 1 行の中のかっこの深さの増減（型の中の `{ … }` が何行にもわたるので数える） */
function depthChange(line: string): number {
  let change = 0;
  for (const char of line) {
    if (char === "{" || char === "(" || char === "[") change++;
    else if (char === "}" || char === ")" || char === "]") change--;
  }
  return change;
}

/** `lines[from]` から始まる欄・関数 1 つぶんの最後の行（型が何行にもわたれば、閉じるまで） */
function memberEnd(lines: readonly string[], from: number): number {
  let at = from;
  let depth = depthChange(lines[at]!);
  while (depth > 0 && at + 1 < lines.length) {
    at++;
    depth += depthChange(lines[at]!);
  }
  return at;
}

/** `lines[from]` から始まる JSDoc の最後の行 */
function docEnd(lines: readonly string[], from: number): number {
  let at = from;
  while (!lines[at]!.trimEnd().endsWith("*/") && at + 1 < lines.length) at++;
  return at;
}

/**
 * `export declare class … {` の中から、`keep` に無い欄と関数を落とす。
 * **説明の JSDoc も一緒に落とす**（説明だけが残ると、何の説明か分からない）。
 */
export function pruneClass(dts: string, keep: ReadonlySet<string>): string {
  const lines = dts.split("\n");
  const out: string[] = [];
  let inClass = false;
  let doc: string[] = [];
  for (let at = 0; at < lines.length; at++) {
    const line = lines[at]!;
    if (!inClass) {
      out.push(line);
      inClass = /^export declare class \w+.*\{$/.test(line);
    } else if (line === "}") {
      out.push(line);
      inClass = false;
    } else if (line.trimStart().startsWith("/**")) {
      const end = docEnd(lines, at);
      doc = lines.slice(at, end + 1);
      at = end;
    } else {
      const end = memberEnd(lines, at);
      const name = memberName(line);
      if (name !== null && (keep.has(name) || ALWAYS_KEEP.has(name))) out.push(...doc, ...lines.slice(at, end + 1));
      doc = [];
      at = end;
    }
  }
  return out.join("\n");
}

/** 鍵の名前。JavaScript の名前に使えない字があれば引用符で囲む */
function propertyKey(key: string): string {
  const optional = key.endsWith("?");
  const name = optional ? key.slice(0, -1) : key;
  const written = /^[A-Za-z_$][\w$]*$/.test(name) ? name : JSON.stringify(name);
  return optional ? `${written}?` : written;
}

/** 出来事の型（`types/events.d.ts`）。**`api.json` から作る生成物** */
export function renderEventTypes(manifest: ApiManifest): string {
  const events = Object.entries(manifest.events);
  const elements = Object.entries(manifest.elements);
  const lines = [
    "/**",
    " * 部品が出す出来事の型。**生成物です。手で書かないでください**",
    " * （`packages/elements/api.json` から `pnpm agent-doc:build` で作ります）。",
    " */",
    ...elements.map(([tag, entry]) => `import type { ${entry.class} } from "./${tag}.js";`),
    "",
    "/** 出来事の名前と、その `detail` の形 */",
    "export interface MmjEventDetail {",
    ...events.flatMap(([name, event]) => [
      `  /** ${event.description} */`,
      `  ${JSON.stringify(name)}: {`,
      ...Object.entries(event.detail).map(([key, type]) => `    ${propertyKey(key)}: ${type};`),
      "  };",
    ]),
    "}",
    "",
    '/** 出来事そのもの。`(event: MmjEvent<"mmj-time">) => …` のように使う */',
    "export type MmjEvent<Name extends keyof MmjEventDetail> = CustomEvent<MmjEventDetail[Name]>;",
    "",
    "declare global {",
    "  /** 部品の出来事。要素から出て、地図と `document` まで上がる */",
    "  interface MmjEvents {",
    ...events.map(([name]) => `    ${JSON.stringify(name)}: CustomEvent<MmjEventDetail[${JSON.stringify(name)}]>;`),
    "  }",
    "  interface HTMLElementEventMap extends MmjEvents {}",
    "  interface DocumentEventMap extends MmjEvents {}",
    "  interface HTMLElementTagNameMap {",
    ...elements.map(([tag, entry]) => `    ${JSON.stringify(tag)}: ${entry.class};`),
    "  }",
    "}",
    "",
  ];
  return lines.join("\n");
}

const EVENT_EXPORT = 'export type { MmjEvent, MmjEventDetail } from "./events.js";';

/** 入口（`index.d.ts`）に、出来事の型を書き出す 1 行を足す */
export function withEventTypes(indexDts: string): string {
  if (indexDts.includes(EVENT_EXPORT)) return indexDts;
  return `${indexDts.replace(/\n*$/, "\n")}${EVENT_EXPORT}\n`;
}
