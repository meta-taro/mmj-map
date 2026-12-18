#!/usr/bin/env node
/**
 * エージェント向けの入口を組み立て、腐っていないかを見る。
 *
 *   pnpm agent-doc:build    # llms.txt / llms-full.txt を作り直す
 *   pnpm agent-doc:check    # 文書が古びていたら落とす（pnpm gate の中）
 *
 * **ここだけが外界（ファイル）に触る。**判断は `attrs.ts` / `content.ts` / `materials.ts`。
 *
 * ## check が見ている 4 つ
 *
 * 1. **ソースが読んでいる属性が、文書に出ているか**（足して書き忘れたら落ちる）
 * 2. **見本が、実在しない属性を使っていないか**（消したのに残っていたら落ちる）。
 *    `content.ts` の SNIPPET と、**npm が頁として出す README** の両方を見る
 * 3. **索引のリンクが実在するか**（配ったら 404、を止める）
 * 4. **生成物が最新か**（`build` を忘れて commit したら落ちる）
 * 5. **AI が読む素材が揃っているか**（`description` / `keywords` / 使いどころが最初の節か）。
 *    **「AI に見つかるか」は見ていない**——理由は `materials.ts` の頭に書いた
 * 6. **公開の口の一覧（`packages/elements/api.json`）がソースと合っているか**
 *    （出来事と `detail` の鍵・部品の関数・入口が書き出す名前。`api.ts`）
 * 7. **配る型（`packages/elements/types/`）が最新か**。ソースの JSDoc と一覧から作る（`types.ts`）
 * 8. **出した版の口を壊していないか**。`released-api.json`（最後に出した版の口）と比べる（`compat.ts`）
 * 9. **見本の MapLibre の版が、手元で試している版と同じか**（`content.ts` の `stalePins`）
 *
 * **落ちない検査は検査ではない。**どれも 1 度わざと壊して、赤くなることを見ている。
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  attributesInDoc,
  attributesInHtml,
  attributesInSource,
  htmlBlocksInMarkdown,
  undocumented,
  unknownInText,
} from "./attrs.js";
import { compareApi, eventsInSource, exportsInSource, membersInSource, renderApi, type ApiManifest, type ApiSource } from "./api.js";
import { breakingChanges, surfaceOf, type Surface } from "./compat.js";
import { pruneClass, renderEventTypes, withEventTypes } from "./types.js";
import { SNIPPET, buildIndex, buildSitemap, stalePins, type IndexLink } from "./content.js";
import { checkPackageMaterials, checkUseCaseFirst } from "./materials.js";

// src/cli.ts → tools/agent-doc → tools → リポジトリの根（**3 つ上**）
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const elementsDir = path.join(repoRoot, "packages/elements/src");
const reference = path.join(repoRoot, "docs/elements/README.md");
/** npm が頁として出す README。**導入する人が最初に読む見本がここにある** */
const packageReadme = path.join(repoRoot, "packages/elements/README.md");

/** npm に出る素材。**AI の要約と npm の検索がここを拾う**（`materials.ts`） */
const packageJson = "packages/elements/package.json";
const aeoReadmes = ["packages/elements/README.md", "packages/elements/README.ja.md"];

/** 公開サイトの根。**ここが変わったら生成し直す**（相対リンクを出さないため） */
const SITE = "https://meta-taro.github.io/mmj-map/";

/** 生成物の置き場。**公開サイトと npm パッケージの両方へ同じものを置く** */
const INDEX_OUT = ["apps/demo/llms.txt", "packages/elements/llms.txt"];
const FULL_OUT = ["apps/demo/llms-full.txt"];

/** 公開の口の一覧。**属性のほかに外から触れるもの**（出来事・関数・入口の名前） */
const apiManifest = path.join(repoRoot, "packages/elements/api.json");
const PACKAGE_NAME = "@mmj-map/elements";

/** 文書の中で、一覧から作った表を差し込む所。**印の間は手で書かない**（build で上書きされる） */
const API_START = "<!-- api:start -->";
const API_END = "<!-- api:end -->";

/**
 * 最後に出した版の口。**版を上げた commit の build でだけ書き換わる**
 * （版が同じあいだは、出した日の口のまま残る。いまの口はそこから足すだけにする）
 */
const RELEASED_API = "tools/agent-doc/released-api.json";
const RELEASED_COMMENT =
  "最後に npm へ出した版の口。pnpm agent-doc:build が、packages/elements/package.json の版を上げたときだけ書き換える。手で書き換えるのは口をわざと壊すときだけで、そのときは 1.0 の条件の 3（docs/roadmap.md）が数え直しになる。";

/** 写される見本がある文書。**ここに書いた MapLibre の版を、導入する人がそのまま使う** */
const PINNED_DOCS = [
  "README.md",
  "README.ja.md",
  "docs/elements/README.md",
  "packages/elements/README.md",
  "packages/elements/README.ja.md",
  ...["en", "ja", "vi", "zh-CN", "zh-TW"].map((lang) => `docs/install/${lang}.md`),
];

/** 配る型の置き場 */
const TYPES_DIR = "packages/elements/types";

/** HTML の素の属性。**MMJ のものではない**ので、見本の中にあっても咎めない */
const PLAIN_HTML_ATTRS = new Set(["rel", "href", "src", "type"]);

/** 索引に載せる頁。**人が書く。**何が分かる頁かは、機械には書けない。 */
const LINKS: readonly IndexLink[] = [
  { section: "はじめに", title: "入れ方（日本語）", path: "https://github.com/meta-taro/mmj-map/blob/develop/docs/install/ja.md", note: "タイル・スタイル・部品の 3 つを置くまで" },
  { section: "はじめに", title: "Install (English)", path: "https://github.com/meta-taro/mmj-map/blob/develop/docs/install/en.md", note: "the same, in English" },
  { section: "見本", title: "素の地図", path: "plain.html", note: "HTML だけで地図を 1 枚置く" },
  { section: "見本", title: "お店を見て回る", path: "shops.html", note: "点に自前の SVG・カード・決済タブ・一覧との連動" },
  { section: "見本", title: "建物を立てる", path: "3d.html", note: "3d 属性で建物を押し出す" },
  { section: "見本", title: "3D で道案内", path: "3d-route.html", note: "建物を立てたまま経路と案内を描く" },
  { section: "見本", title: "線だけで道案内", path: "walk.html", note: "経路の線だけから、曲がり角の案内・目印・名札・徒歩の分数を出す" },
  { section: "見本", title: "点をまとめる", path: "cluster.html", note: "点が多いときにまとめて見せる" },
  { section: "見本", title: "配色を見くらべる", path: "themes.html", note: "6 枚のスタイルを並べる" },
  { section: "きまり", title: "ライセンスと帰属表示", path: "https://github.com/meta-taro/mmj-map/blob/develop/LICENSES.md", note: "ODbL。帰属表示を画面から外さない" },
];

/** 属性の正本（`packages/elements/src/*.js`） */
function sourceAttributes(): string[] {
  const files = readdirSync(elementsDir).filter((name) => name.endsWith(".js"));
  const found = files.flatMap((name) => attributesInSource(readFileSync(path.join(elementsDir, name), "utf8")));
  return [...new Set(found)].sort();
}

function readManifest(): ApiManifest {
  return JSON.parse(readFileSync(apiManifest, "utf8")) as ApiManifest;
}

/** ソースから、公開の口を読む。`define("mmj-x", MmjX)` を部品の一覧の正本にする */
function sourceApi(): ApiSource {
  const read = (file: string): string => readFileSync(path.join(elementsDir, file), "utf8");
  const index = read("index.js");
  const defined = Object.fromEntries([...index.matchAll(/define\("(mmj-[a-z-]+)", (\w+)\)/g)].map((match) => [match[1]!, match[2]!]));
  const elements = Object.fromEntries(
    Object.keys(defined).map((tag) => {
      const text = read(`${tag}.js`);
      return [tag, { events: eventsInSource(text), members: membersInSource(text) }];
    }),
  );
  const pkg = JSON.parse(readFileSync(path.join(repoRoot, packageJson), "utf8")) as { exports: Record<string, string | { default: string }> };
  const modules = Object.fromEntries(
    Object.entries(pkg.exports).map(([entry, target]) => [
      entry === "." ? PACKAGE_NAME : `${PACKAGE_NAME}/${entry.replace(/^\.\//, "")}`,
      exportsInSource(readFileSync(path.join(repoRoot, "packages/elements", typeof target === "string" ? target : target.default), "utf8")),
    ]),
  );
  return { elements, modules, defined, indexExports: exportsInSource(index) };
}

/** いまの口。版は `packages/elements/package.json` から */
function currentSurface(): Surface {
  const { version } = JSON.parse(readFileSync(path.join(repoRoot, packageJson), "utf8")) as { version: string };
  return surfaceOf(version, sourceAttributes(), readManifest());
}

function readReleased(): Surface | null {
  const text = readOrNull(RELEASED_API);
  if (text === null) return null;
  const { $comment: _comment, ...surface } = JSON.parse(text) as Surface & { $comment?: string };
  return surface;
}

/**
 * 出した版の口との食い違い。**版が上がっていれば、写し直す前に壊していないかを見る**。
 *
 * @returns 書き直すべき中身（版が同じなら null）と、壊したもの
 */
function releasedState(): { rewrite: string | null; breaks: string[]; released: Surface | null } {
  const released = readReleased();
  const now = currentSurface();
  const breaks = released === null ? [] : breakingChanges(released, now);
  const rewrite = released?.version === now.version ? null : `${JSON.stringify({ $comment: RELEASED_COMMENT, ...now }, null, 2)}\n`;
  return { rewrite, breaks, released };
}

/**
 * 配る型。`tsc` がソースの JSDoc から書き出したものを、一覧に合わせて整える。
 *
 * **書き出し先は一時の場所。**check でも同じものを作って比べるので、
 * 手元の `types/` を書き換えずに済む。
 */
function typeFiles(): { file: string; text: string }[] {
  const out = mkdtempSync(path.join(tmpdir(), "mmj-types-"));
  try {
    const args = ["--filter", "@mmj-map/elements", "exec", "tsc", "-p", "tsconfig.types.json", "--outDir", out];
    // Windows では pnpm が pnpm.cmd なので、殻を通さないと見つからない。
    // 殻へは引数を並べて渡さず、1 本の文字にする（並べると Node が警告を出す）。中身はこちらで決めた固定の語と一時の場所だけ
    const result =
      process.platform === "win32"
        ? spawnSync(`pnpm ${args.map((arg) => `"${arg}"`).join(" ")}`, { cwd: repoRoot, encoding: "utf8", shell: true })
        : spawnSync("pnpm", args, { cwd: repoRoot, encoding: "utf8" });
    if (result.status !== 0) throw new Error(`型を書き出せませんでした:\n${result.stdout}${result.stderr}`);
    const manifest = readManifest();
    const keep = new Map(Object.entries(manifest.elements).map(([tag, entry]) => [`${tag}.d.ts`, new Set([...entry.properties, ...entry.methods])]));
    const files = readdirSync(out)
      .filter((name) => name.endsWith(".d.ts"))
      .sort()
      .map((name) => {
        const text = readFileSync(path.join(out, name), "utf8");
        const kept = keep.get(name);
        const shaped = name === "index.d.ts" ? withEventTypes(text) : kept ? pruneClass(text, kept) : text;
        return { file: `${TYPES_DIR}/${name}`, text: shaped };
      });
    return [...files, { file: `${TYPES_DIR}/events.d.ts`, text: renderEventTypes(manifest) }];
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

/** 文書の印の間を、一覧から作った表で置き換えたもの */
function referenceWithApi(): string {
  const text = readFileSync(reference, "utf8");
  const start = text.indexOf(API_START);
  const end = text.indexOf(API_END);
  if (start === -1 || end < start) return text;
  return `${text.slice(0, start + API_START.length)}\n\n${renderApi(readManifest())}\n${text.slice(end)}`;
}

function generated(): { file: string; text: string }[] {
  const attributes = sourceAttributes();
  const index = buildIndex({ site: SITE, links: LINKS, attributes });
  // **文書の表も生成物。**一覧を変えて build を忘れたら、下の 4 で落ちる
  const full = referenceWithApi();
  // **索引も生成物。**手で書くと、頁を足したときに古いまま残る
  const pages = readdirSync(path.join(repoRoot, "apps/demo")).filter((name) => name.endsWith(".html"));
  return [
    ...INDEX_OUT.map((file) => ({ file, text: index })),
    { file: "docs/elements/README.md", text: full },
    ...FULL_OUT.map((file) => ({ file, text: full })),
    { file: "apps/demo/sitemap.xml", text: buildSitemap(SITE, pages) },
    ...typeFiles(),
  ];
}

function readOrNull(file: string): string | null {
  try {
    return readFileSync(path.join(repoRoot, file), "utf8");
  } catch {
    return null;
  }
}

function commandBuild(): number {
  // **口を壊したまま版を上げない。**写し直すと、壊したことが記録から消える
  const { rewrite, breaks, released } = releasedState();
  if (breaks.length > 0) {
    console.error(`${released?.version} で出した口を壊しています（${RELEASED_API} は書き換えません）:`);
    for (const line of breaks) console.error(`  - ${line}`);
    return 1;
  }
  // **先に全部作ってから消す。**tsc が落ちたときに types/ を空にして終わらないため
  const files = rewrite === null ? generated() : [...generated(), { file: RELEASED_API, text: rewrite }];
  // **作らなくなった型を残さない。**消したソースの型が残ると、無い関数が型で引けてしまう
  rmSync(path.join(repoRoot, TYPES_DIR), { recursive: true, force: true });
  mkdirSync(path.join(repoRoot, TYPES_DIR), { recursive: true });
  for (const { file, text } of files) {
    writeFileSync(path.join(repoRoot, file), text, "utf8");
    console.log(`書きました: ${file}`);
  }
  return 0;
}

function commandCheck(): number {
  const attributes = sourceAttributes();
  const problems: string[] = [];

  // 1. 足して、書き忘れていないか
  for (const name of undocumented(attributes, attributesInDoc(readFileSync(reference, "utf8")), [])) {
    problems.push(`属性 ${name} が docs/elements/README.md に出ていません（ソースは読んでいます）`);
  }

  // 2. 消したのに、見本に残っていないか
  for (const name of unknownInText([SNIPPET], attributes, attributesInHtml)) {
    if (PLAIN_HTML_ATTRS.has(name)) continue;
    problems.push(`見本（content.ts の SNIPPET）が ${name} を使っていますが、ソースにありません`);
  }

  // 2b. npm に出る README の見本が、実在しない属性を使っていないか。
  //
  // ここは npm の頁そのもので、導入する人が最初に読む。間違っていると、
  // 写した HTML が黙って効かない（**知らない属性名は例外にならない**）。
  // 2026-10-07 に実際に 3 つ間違えた——`lnglat`（正しくは `center`）・
  // `label`（存在しない）・`card-photos`（正しくは `card-images`）。
  // 人が気をつける方式は漏れるので、ここも機械で見る。
  //
  // **これで捕まるのは「どの部品にも無い名前」だけ。**上の 3 つで言えば
  // `label` と `card-photos` は捕まるが、**`lnglat` は捕まらない**
  // （`mmj-marker` には実在するため）。部品ごとの対応までは見ていない。
  // 見落とす範囲を承知で置いている——**0 件は「正しい」ではない。**
  const readmeExamples = htmlBlocksInMarkdown(readFileSync(packageReadme, "utf8"));
  for (const name of unknownInText(readmeExamples, attributes, attributesInHtml)) {
    if (PLAIN_HTML_ATTRS.has(name)) continue;
    problems.push(`packages/elements/README.md が ${name} を使っていますが、ソースにありません`);
  }

  // 3. 索引のリンクが実在するか。
  //
  // **エージェント向けの入口として配っているのに、10 本中 4 本が 404 だった**
  // （2026-10-06 実測）。公開サイトに無い頁へ、サイトの根を付けて書いていた。
  // 外（https）は相手の都合なので見ない。**こちらが出す頁だけを見る。**
  for (const link of LINKS) {
    if (/^https?:\/\//i.test(link.path)) continue;
    if (readOrNull(`apps/demo/${link.path}`) === null) {
      problems.push(`索引のリンク ${link.path} が apps/demo にありません（配ると 404 になります）`);
    }
  }

  // 4. 生成物が最新か（**build を忘れて commit したら落ちる**）
  const expected = generated();
  for (const { file, text } of expected) {
    const current = readOrNull(file);
    if (current === null) problems.push(`${file} がありません。pnpm agent-doc:build を走らせてください`);
    else if (current !== text) problems.push(`${file} が古いままです。pnpm agent-doc:build を走らせてください`);
  }
  // 4b. 作らなくなった型が残っていないか
  const made = new Set(expected.map(({ file }) => file));
  const present = readOrNull(`${TYPES_DIR}/index.d.ts`) === null ? [] : readdirSync(path.join(repoRoot, TYPES_DIR));
  for (const name of present.filter((entry) => entry.endsWith(".d.ts"))) {
    if (!made.has(`${TYPES_DIR}/${name}`)) problems.push(`${TYPES_DIR}/${name} は、もう作らない型です。pnpm agent-doc:build を走らせてください`);
  }

  // 5. AI が読む素材が揃っているか。
  //
  // **「AI に見つかるか」は見ていない**（相手の中身も時期も変わるので、
  // 人が引いて記録して日を置いて比べるしかない——`docs/pdca.md`）。
  // ここで見るのは**素材が揃っているか**だけ。混ぜると、測っていないのに緑になる。
  const pkgText = readOrNull(packageJson);
  if (pkgText === null) {
    problems.push(`${packageJson} が読めません`);
  } else {
    for (const line of checkPackageMaterials(JSON.parse(pkgText))) {
      problems.push(`${packageJson}: ${line}`);
    }
  }
  for (const file of aeoReadmes) {
    const text = readOrNull(file);
    if (text === null) {
      problems.push(`${file} が読めません`);
      continue;
    }
    for (const line of checkUseCaseFirst(text)) problems.push(`${file}: ${line}`);
  }

  // 6. 公開の口の一覧が、ソースと合っているか。
  //
  // 出来事の名前を 1 字変えても、受けている頁は**黙って何も受け取らなくなる**だけで、
  // テストも lint も通る。属性と同じく、機械に数えさせる。
  // **detail の鍵は、ソースで見えるものだけを照らす**（よそから受け取って渡すものと、
  // `...x` で広げたものの中身は、ここからは見えない）。
  const api = sourceApi();
  if (!readFileSync(reference, "utf8").includes(API_START)) problems.push(`docs/elements/README.md に ${API_START} の印がありません`);
  for (const line of compareApi(readManifest(), api)) problems.push(`packages/elements/api.json: ${line}`);

  // 8. 出した版の口を壊していないか（1.0 の条件の 3・docs/roadmap.md）。
  //
  // 属性を 1 つ改名しても、テストも lint も通る。**写した HTML が黙って効かなくなる**だけ。
  // 版を上げた commit では、写し直しを忘れていないかも見る（忘れると、次の版で比べる相手が古い）。
  const { rewrite, breaks, released } = releasedState();
  if (released === null) problems.push(`${RELEASED_API} がありません。pnpm agent-doc:build を走らせてください`);
  else if (rewrite !== null) problems.push(`${RELEASED_API} が ${released.version} のままです。版を上げたら pnpm agent-doc:build を走らせてください`);
  for (const line of breaks) problems.push(`${released?.version} で出した口を壊しています: ${line}`);

  // 9. 見本の MapLibre の版が、手元で試している版と同じか
  const tested = (JSON.parse(readFileSync(path.join(repoRoot, "package.json"), "utf8")) as { devDependencies: Record<string, string> }).devDependencies["maplibre-gl"]!;
  for (const [file, text] of [["content.ts の SNIPPET", SNIPPET], ...PINNED_DOCS.map((doc) => [doc, readOrNull(doc) ?? ""])] as const) {
    for (const version of stalePins(text, tested)) problems.push(`${file} の見本が maplibre-gl@${version} を読んでいます（試しているのは ${tested}）`);
  }

  if (problems.length > 0) {
    console.error("エージェント向けの文書が古びています:");
    for (const line of problems) console.error(`  - ${line}`);
    return 1;
  }

  console.log(
    `検査: 属性 ${attributes.length} 件・部品 ${Object.keys(api.defined).length} 個・出来事 ${Object.keys(readManifest().events).length} 件・生成物 ${INDEX_OUT.length + FULL_OUT.length} 本・素材 ${aeoReadmes.length + 1} 本`,
  );
  console.log("OK 文書とソースは一致しています");
  return 0;
}

const command = process.argv[2];
if (command === "build") process.exitCode = commandBuild();
else if (command === "check") process.exitCode = commandCheck();
else {
  console.error("使い方: cli.ts <build | check>");
  process.exitCode = 2;
}
