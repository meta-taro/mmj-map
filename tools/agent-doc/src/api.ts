/**
 * **公開の口の一覧（`packages/elements/api.json`）と、ソースを照らす。**
 *
 * 属性は `attrs.ts` が見ている。ここで見るのは、属性のほかに外から触れるもの:
 *
 * - 部品が出す**出来事**（`mmj-time` など）と、その `detail` の鍵
 * - 部品の**関数**（`seek()` など）と取り出し口（`value` など）
 * - `@mmj-map/elements/track` などの**入口が書き出す名前**
 *
 * **正本はソース。**一覧は、ソースに書けない「説明」と「`detail` の型」を足すための置き場。
 * 足して一覧を忘れても、消して一覧に残しても、ここが落とす。
 *
 * ここは読むだけの純粋関数。ファイルには触らない（触るのは `cli.ts`）。
 */

/** `{ … }` の上の段にある鍵。`open` は「広げた値（`...x`）があって、鍵が全部は見えない」 */
export interface ObjectShape {
  keys: string[];
  open: boolean;
}

/** ソースが出している出来事。`shape` が null なら、よそから受け取った detail をそのまま渡している */
export interface FoundEvent {
  name: string;
  shape: ObjectShape | null;
}

export interface Members {
  methods: string[];
  accessors: string[];
  fields: string[];
}

export interface ApiManifest {
  elements: Record<string, { class: string; properties: string[]; methods: string[]; events: string[] }>;
  events: Record<string, { description: string; detail: Record<string, string> }>;
  modules: Record<string, string[]>;
}

/** ソースから読んだもの。`cli.ts` が集める */
export interface ApiSource {
  elements: Record<string, { events: FoundEvent[]; members: Members }>;
  modules: Record<string, string[]>;
  /** `define("mmj-x", MmjX)` の対応 */
  defined: Record<string, string>;
  /** `index.js` が書き出している名前 */
  indexExports: string[];
}

const sorted = (names: Iterable<string>): string[] => [...new Set(names)].sort();

const OPEN = "{([";
const CLOSE = "})]";

/**
 * 字を 1 つずつ読み、かっこの深さを数える。文字列の中のかっこは数えない。
 * **テンプレート文字列の `${ }` の中は、式として数える**（`{` が入れ子になる）。
 *
 * @param onChar 文字列の外で、字を読むたびに呼ぶ。true を返したら止める
 * @returns 止めた位置（止めなければ末尾）
 */
function scan(text: string, start: number, onChar: (char: string, at: number, depth: number) => boolean): number {
  let depth = 0;
  let quote: string | null = null;
  for (let at = start; at < text.length; at++) {
    const char = text[at]!;
    if (quote !== null) {
      if (char === "\\") at++;
      else if (quote === "`" && char === "$" && text[at + 1] === "{") at = closing(text, at + 1);
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'" || char === "`") {
      quote = char;
      continue;
    }
    if (OPEN.includes(char)) depth++;
    else if (CLOSE.includes(char)) depth--;
    if (onChar(char, at, depth)) return at;
  }
  return text.length;
}

/** `text[start]` のかっこと対になる閉じかっこの位置 */
function closing(text: string, start: number): number {
  return scan(text, start, (char, _at, depth) => CLOSE.includes(char) && depth === 0);
}

/** `text[start]` の `{` から、対になる `}` までの文字列 */
function balanced(text: string, start: number): string {
  return text.slice(start, closing(text, start) + 1);
}

/** `{ a, b: x, ...c }` の中身を、上の段のカンマで切る */
function topLevelParts(literal: string): string[] {
  const parts: string[] = [];
  let from = 1;
  scan(literal, 0, (char, at, depth) => {
    if ((char === "," && depth === 1) || (CLOSE.includes(char) && depth === 0)) {
      parts.push(literal.slice(from, at));
      from = at + 1;
    }
    return false;
  });
  return parts.map((part) => part.trim()).filter((part) => part !== "");
}

/** `{ … }` の上の段の鍵 */
export function objectShape(literal: string): ObjectShape {
  const keys: string[] = [];
  let open = false;
  for (const part of topLevelParts(literal)) {
    if (part.startsWith("...")) {
      open = true;
      continue;
    }
    const key = /^([A-Za-z_$][\w$]*)\s*(?::|$)/.exec(part);
    if (key) keys.push(key[1]!);
  }
  return { keys: sorted(keys), open };
}

/** 出し口: `new CustomEvent("mmj-…", options)` と `#announce("mmj-…", detail)` */
const DISPATCH = /new CustomEvent\("([a-z][a-z0-9-]*)",\s*|#announce\("(mmj-[a-z0-9-]*)"\s*(,\s*)?/g;

/** 直前の `const detail = { … }` を探す範囲。**同じ関数の中**だけを見るため、遡るのはここまで */
const LOOK_BACK = 1500;

/** `detail` という名前の変数を渡していれば、直前の `const detail = { … }` を読む */
function detailVariable(text: string, before: number): ObjectShape | null {
  const from = Math.max(0, before - LOOK_BACK);
  const at = text.slice(from, before).lastIndexOf("const detail = {");
  if (at === -1) return null;
  return objectShape(balanced(text, from + at + "const detail = ".length));
}

/** CustomEvent の 2 つ目の引数（options）から detail の形を読む */
function shapeInOptions(text: string, at: number, dispatchedAt: number): ObjectShape | null {
  if (text[at] !== "{") return null;
  const part = topLevelParts(balanced(text, at)).find((entry) => /^detail\b/.test(entry));
  if (part === undefined) return null;
  if (part === "detail") return detailVariable(text, dispatchedAt);
  const value = part.replace(/^detail\s*:\s*/, "");
  return value.startsWith("{") ? objectShape(value) : null;
}

/** `#announce` の 2 つ目の引数（detail そのもの）から形を読む */
function shapeOfArgument(text: string, at: number): ObjectShape | null {
  if (text[at] === "{") return objectShape(balanced(text, at));
  return /^detail\b/.test(text.slice(at)) ? detailVariable(text, at) : null;
}

/** ソースが出している出来事。名前を変数で渡す出し口（`#announce` の中身）は数えない */
export function eventsInSource(text: string): FoundEvent[] {
  return [...text.matchAll(DISPATCH)].map((match) => {
    const after = match.index + match[0].length;
    if (match[1] !== undefined) return { name: match[1], shape: shapeInOptions(text, after, match.index) };
    return { name: match[2]!, shape: match[3] === undefined ? null : shapeOfArgument(text, after) };
  });
}

/** 部品の生まれ死にの呼び口。**ブラウザが呼ぶもの**で、外の人が呼ぶ関数ではない */
const LIFECYCLE = new Set(["constructor", "connectedCallback", "disconnectedCallback", "attributeChangedCallback", "adoptedCallback"]);

/** クラスの上の段（字下げ 2 つ）にある、公開の関数・取り出し口・欄 */
export function membersInSource(text: string): Members {
  const methods: string[] = [];
  const accessors: string[] = [];
  const fields: string[] = [];
  for (const line of text.split("\n")) {
    if (!line.startsWith("  ") || line.startsWith("   ")) continue;
    const body = line.slice(2);
    if (body.startsWith("static ") || body.startsWith("#")) continue;
    const accessor = /^(?:get|set) ([a-zA-Z]\w*)\(/.exec(body);
    const method = /^(?:async )?([a-zA-Z]\w*)\(.*\{\s*\}?\s*$/.exec(body);
    const field = /^([a-zA-Z]\w*)\s*=/.exec(body);
    if (accessor) accessors.push(accessor[1]!);
    else if (method && !LIFECYCLE.has(method[1]!)) methods.push(method[1]!);
    else if (field) fields.push(field[1]!);
  }
  return { methods: sorted(methods), accessors: sorted(accessors), fields: sorted(fields) };
}

/** 書き出している名前（`export function` / `const` / `class` と、`export { a, b as c }`） */
export function exportsInSource(text: string): string[] {
  const names: string[] = [];
  for (const match of text.matchAll(/^export (?:async )?(?:function\*?|const|let|class) ([A-Za-z_$][\w$]*)/gm)) names.push(match[1]!);
  for (const match of text.matchAll(/^export \{([^}]*)\}/gm)) {
    for (const entry of match[1]!.split(",")) {
      const name = entry.trim().split(/\s+as\s+/).pop();
      if (name) names.push(name);
    }
  }
  return sorted(names);
}

/** `drawn?` の `?` を外した鍵の名前 */
const bare = (key: string): string => key.replace(/\?$/, "");

function compareDetail(tag: string, event: FoundEvent, detail: Record<string, string>): string[] {
  if (event.shape === null) return [];
  const problems: string[] = [];
  const keys = Object.keys(detail);
  for (const key of event.shape.keys) {
    if (!keys.some((entry) => bare(entry) === key)) problems.push(`${tag} の ${event.name} の detail.${key} が api.json にありません`);
  }
  if (event.shape.open) return problems;
  for (const key of keys) {
    if (!key.endsWith("?") && !event.shape.keys.includes(key)) problems.push(`api.json の ${event.name} の detail.${key} を、${tag} は渡していません`);
  }
  return problems;
}

function compareEvents(tag: string, declared: readonly string[], found: readonly FoundEvent[], manifest: ApiManifest): string[] {
  const problems: string[] = [];
  for (const event of found) {
    if (!declared.includes(event.name)) problems.push(`${tag} が出す出来事 ${event.name} が api.json にありません`);
    else problems.push(...compareDetail(tag, event, manifest.events[event.name]?.detail ?? {}));
  }
  const names = new Set(found.map((event) => event.name));
  for (const name of declared) {
    if (!names.has(name)) problems.push(`api.json の ${tag} は ${name} を出すとありますが、ソースは出していません`);
    if (manifest.events[name] === undefined) problems.push(`api.json の events に ${name} の説明がありません`);
  }
  return problems;
}

function compareMembers(tag: string, entry: ApiManifest["elements"][string], members: Members): string[] {
  return [
    ...members.methods.filter((name) => !entry.methods.includes(name)).map((name) => `${tag} の関数 ${name} が api.json にありません`),
    ...members.accessors.filter((name) => !entry.properties.includes(name)).map((name) => `${tag} の取り出し口 ${name} が api.json にありません`),
    ...entry.methods.filter((name) => !members.methods.includes(name)).map((name) => `api.json の ${tag}.${name}() がソースにありません`),
    ...entry.properties
      .filter((name) => !members.accessors.includes(name) && !members.fields.includes(name))
      .map((name) => `api.json の ${tag}.${name} がソースにありません`),
  ];
}

function compareModules(declared: ApiManifest["modules"], found: ApiSource["modules"]): string[] {
  const problems: string[] = [];
  for (const [entry, names] of Object.entries(found)) {
    const listed = declared[entry];
    if (listed === undefined) {
      problems.push(`入口 ${entry} が api.json にありません`);
      continue;
    }
    for (const name of names) if (!listed.includes(name)) problems.push(`${entry} が書き出す ${name} が api.json にありません`);
    for (const name of listed) if (!names.includes(name)) problems.push(`api.json の ${entry} の ${name} を、ソースは書き出していません`);
  }
  for (const entry of Object.keys(declared)) {
    if (found[entry] === undefined) problems.push(`api.json の入口 ${entry} が package.json の exports にありません`);
  }
  return problems;
}

/** 一覧とソースの食い違い。**両向きに見る**（足して書き忘れた／消して残った） */
export function compareApi(manifest: ApiManifest, source: ApiSource): string[] {
  const problems: string[] = [];
  for (const [tag, className] of Object.entries(source.defined)) {
    const entry = manifest.elements[tag];
    if (entry === undefined) {
      problems.push(`部品 ${tag} が api.json にありません`);
      continue;
    }
    if (!source.indexExports.includes(className)) problems.push(`${tag} の ${className} を index.js から書き出していません（型でも引けなくなります）`);
    const found = source.elements[tag] ?? { events: [], members: { methods: [], accessors: [], fields: [] } };
    problems.push(...compareEvents(tag, entry.events, found.events, manifest), ...compareMembers(tag, entry, found.members));
  }
  for (const tag of Object.keys(manifest.elements)) {
    if (source.defined[tag] === undefined) problems.push(`api.json の部品 ${tag} を、index.js は定義していません`);
  }
  problems.push(...compareModules(manifest.modules, source.modules));
  return problems;
}

/** 表のセルの中のコード。**型の `|` はセルの区切りと読まれる**ので `\\|` にする */
const code = (text: string): string => `\`${text.replaceAll("|", "\\|")}\``;

/** 文書へ差し込む表（`docs/elements/README.md` の印の間） */
export function renderApi(manifest: ApiManifest): string {
  const emitters = (name: string): string =>
    Object.entries(manifest.elements)
      .filter(([, entry]) => entry.events.includes(name))
      .map(([tag]) => code(tag))
      .join(" ");
  const detail = (fields: Record<string, string>): string =>
    Object.entries(fields)
      .map(([key, type]) => code(`${key}: ${type}`))
      .join("<br>");
  const lines = [
    "### 出来事",
    "",
    "| 出来事 | 出す部品 | いつ | `detail` |",
    "|---|---|---|---|",
    ...Object.entries(manifest.events).map(([name, event]) => `| ${code(name)} | ${emitters(name)} | ${event.description} | ${detail(event.detail)} |`),
    "",
    "### 部品の取り出し口と関数",
    "",
    "| 部品 | 取り出し口 | 関数 |",
    "|---|---|---|",
    ...Object.entries(manifest.elements)
      .filter(([, entry]) => entry.properties.length + entry.methods.length > 0)
      .map(([tag, entry]) => `| ${code(tag)} | ${entry.properties.map(code).join(" ")} | ${entry.methods.map((name) => code(`${name}()`)).join(" ")} |`),
    "",
    "### 入口ごとに書き出している名前",
    "",
    "| 入口 | 名前 |",
    "|---|---|",
    ...Object.entries(manifest.modules).map(([entry, names]) => `| ${code(entry)} | ${names.map(code).join(" ")} |`),
  ];
  return `${lines.join("\n")}\n`;
}
