/**
 * **出した版の口と、いまの口を比べる。**1.0 の条件の 3（MINOR を 2 回続けて口を壊さない）を、
 * 人の記憶ではなく機械に数えさせるため（`docs/roadmap.md`）。
 *
 * 「壊す」とは、**出した版で使えたものが、いまは使えない**こと:
 *
 * - 属性・部品・取り出し口・関数・出来事・入口・入口が書き出す名前が**消えた**
 * - 出来事の `detail` の鍵が**消えた**か、**型が変わった**
 *
 * 足すのは壊さない。説明の文の書き換えも壊さない（読む人が困らない）。
 *
 * **属性は部品ごとではなく、全部品をまとめて見る。**属性を読む所が部品の
 * ファイルの外（共通の関数）にもあり、ファイルで分けると、関数を動かしただけで
 * 「消えた」と出るため。ある部品から消して、別の部品にはまだある属性は**捕まらない**。
 *
 * ここは読むだけの純粋関数。ファイルには触らない（触るのは `cli.ts`）。
 */
import type { ApiManifest } from "./api.js";

/** 出した版の口。`released-api.json` に置く */
export interface Surface {
  version: string;
  attributes: string[];
  elements: Record<string, { properties: string[]; methods: string[]; events: string[] }>;
  events: Record<string, Record<string, string>>;
  modules: Record<string, string[]>;
}

const sorted = (names: Iterable<string>): string[] => [...new Set(names)].sort();

/** いまの口。説明の文は持たない（変えても壊さないので、比べない） */
export function surfaceOf(version: string, attributes: readonly string[], manifest: ApiManifest): Surface {
  return {
    version,
    attributes: sorted(attributes),
    elements: Object.fromEntries(
      Object.entries(manifest.elements).map(([tag, entry]) => [
        tag,
        { properties: sorted(entry.properties), methods: sorted(entry.methods), events: sorted(entry.events) },
      ]),
    ),
    events: Object.fromEntries(Object.entries(manifest.events).map(([name, event]) => [name, { ...event.detail }])),
    modules: Object.fromEntries(Object.entries(manifest.modules).map(([entry, names]) => [entry, sorted(names)])),
  };
}

const missing = (before: readonly string[], after: readonly string[]): string[] => before.filter((name) => !after.includes(name));

function elementBreaks(before: Surface["elements"], after: Surface["elements"]): string[] {
  const problems: string[] = [];
  for (const [tag, was] of Object.entries(before)) {
    const now = after[tag];
    if (now === undefined) {
      problems.push(`部品 ${tag} が消えました`);
      continue;
    }
    for (const name of missing(was.properties, now.properties)) problems.push(`${tag} の取り出し口 ${name} が消えました`);
    for (const name of missing(was.methods, now.methods)) problems.push(`${tag} の関数 ${name}() が消えました`);
    for (const name of missing(was.events, now.events)) problems.push(`${tag} が出来事 ${name} を出さなくなりました`);
  }
  return problems;
}

function eventBreaks(before: Surface["events"], after: Surface["events"]): string[] {
  const problems: string[] = [];
  for (const [name, was] of Object.entries(before)) {
    const now = after[name];
    if (now === undefined) {
      problems.push(`出来事 ${name} が消えました`);
      continue;
    }
    for (const [key, type] of Object.entries(was)) {
      if (now[key] === undefined) problems.push(`出来事 ${name} の detail.${key} が消えました`);
      else if (now[key] !== type) problems.push(`出来事 ${name} の detail.${key} の型が ${type} から ${now[key]} に変わりました`);
    }
  }
  return problems;
}

function moduleBreaks(before: Surface["modules"], after: Surface["modules"]): string[] {
  const problems: string[] = [];
  for (const [entry, was] of Object.entries(before)) {
    const now = after[entry];
    if (now === undefined) {
      problems.push(`入口 ${entry} が消えました`);
      continue;
    }
    for (const name of missing(was, now)) problems.push(`${entry} が ${name} を書き出さなくなりました`);
  }
  return problems;
}

/** 出した版（before）で使えて、いま（after）は使えないもの。**片向きだけを見る**（足すのは壊さない） */
export function breakingChanges(before: Surface, after: Surface): string[] {
  return [
    ...missing(before.attributes, after.attributes).map((name) => `属性 ${name} が消えました`),
    ...elementBreaks(before.elements, after.elements),
    ...eventBreaks(before.events, after.events),
    ...moduleBreaks(before.modules, after.modules),
  ];
}
