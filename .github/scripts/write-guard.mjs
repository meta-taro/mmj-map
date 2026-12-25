#!/usr/bin/env node
/**
 * 公開リポへ人の名前・社内の呼び名・出どころを書かせないための門。
 *
 *   node .github/scripts/write-guard.mjs hook             書き込み前のフック（標準入力にツールの入力）
 *   node .github/scripts/write-guard.mjs staged           commit の前（足した行）
 *   node .github/scripts/write-guard.mjs msg <file>       commit の文
 *   node .github/scripts/write-guard.mjs push <base> <head>   push の前
 *
 * 禁止語の一覧はリポの外に置く。一覧そのものが人の名前なので、置いた時点で漏れる。
 * 当たった語は出さず、一覧の何行目かだけを出す。ログやフックの返りも公開の場へ写されうるため。
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { extname, join, relative, resolve } from "node:path";

const SOURCE_RE = /の(指示|依頼|要望|指摘)/;
const DATE_ONLY_RE = /[（(]\d{4}-\d{2}(-\d{2})?[）)]/;
const INTENT_HEAD_RE = /^コメントの意図[:：]\s*$/;
const TRAILER_RE = /^[A-Za-z-]+: /;

const SLASH_COMMENT = new Set([".js", ".mjs", ".cjs", ".ts", ".mts", ".tsx", ".jsx", ".css", ".vue"]);
const HASH_COMMENT = new Set([".sh", ".yml", ".yaml", ".py", ".toml"]);
const NO_EXT_HASH = new Set(["pre-commit", "pre-push", "commit-msg"]);

function listPath() {
  return process.env.MMJ_DENY_WORDS_FILE ?? join(homedir(), ".claude", "deny-words.txt");
}

/** @returns {{ index: number; re: RegExp }[] | null} 一覧が無ければ null */
function loadDenyList() {
  const path = listPath();
  if (!existsSync(path)) return null;
  return readFileSync(path, "utf8")
    .split(/\r?\n/)
    .map((w, i) => ({ index: i + 1, w: w.trim() }))
    .filter(({ w }) => w !== "")
    .map(({ index, w }) => ({ index, re: new RegExp(w) }));
}

/** @param {string} path */
function commentStyle(path) {
  const base = path.split(/[\\/]/).pop() ?? "";
  const ext = extname(base).toLowerCase();
  if (SLASH_COMMENT.has(ext)) return "slash";
  if (ext === ".html") return "html";
  if (HASH_COMMENT.has(ext) || NO_EXT_HASH.has(base)) return "hash";
  return null;
}

/**
 * 行の後ろのコメントの始まり。引用符の中の記号は文字列なので飛ばす。
 * テストや見本は、コメントの形をした文字列をよく持つ。
 * @param {string} line
 */
function trailingComment(line) {
  /** @type {string | null} */
  let quote = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote !== null) {
      if (c === "\\") i++;
      else if (c === quote) quote = null;
    } else if (c === '"' || c === "'" || c === "`") quote = c;
    else if (line.startsWith("//", i) || line.startsWith("/*", i)) return /\s/.test(line[i - 1] ?? " ");
  }
  return false;
}

/** @param {string} line @param {string | null} style */
function isComment(line, style) {
  if (style === null) return false;
  const t = line.trim();
  if (style === "hash") return t.startsWith("#") && !t.startsWith("#!");
  const slash = /^(\/\/|\/\*|\*)/.test(t) || trailingComment(line);
  return style === "html" ? slash || t.startsWith("<!--") : slash;
}

/**
 * 当たった規則を数える。直しの前後で比べ、増えた分だけを「書いた」とみなす。
 * 前からある行を残したままの直しまで止めると、古いファイルに一切触れなくなる。
 * @param {string} text @param {string} path @param {{ index: number; re: RegExp }[]} deny
 */
function tally(text, path, deny) {
  /** @type {Map<string, number>} */
  const counts = new Map();
  const bump = (/** @type {string} */ key) => counts.set(key, (counts.get(key) ?? 0) + 1);
  const style = commentStyle(path);
  for (const line of text.split(/\r?\n/)) {
    for (const { index, re } of deny) if (re.test(line)) bump(`禁止語 #${index}`);
    if (!isComment(line, style)) continue;
    if (SOURCE_RE.test(line)) bump("コメントに出どころ（〜の指示・依頼・要望・指摘）");
    if (DATE_ONLY_RE.test(line)) bump("コメントに日付だけの括弧（履歴は commit の文へ）");
  }
  return counts;
}

/** @param {Map<string, number>} after @param {Map<string, number>} before */
function added(after, before) {
  return [...after].filter(([key, n]) => n > (before.get(key) ?? 0)).map(([key]) => key);
}

/** @param {string} text */
function readStdin(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** @param {string} file */
function insideProject(file) {
  const root = resolve(process.env.CLAUDE_PROJECT_DIR ?? process.cwd());
  const rel = relative(root, resolve(file));
  return rel !== "" && !rel.startsWith("..") && !/^[a-zA-Z]:/.test(rel);
}

/** @param {{ old_string?: string; new_string?: string }[]} edits */
function joinEdits(edits) {
  return {
    before: edits.map((e) => e.old_string ?? "").join("\n"),
    after: edits.map((e) => e.new_string ?? "").join("\n"),
  };
}

/** @param {any} input @returns {{ before: string; after: string } | null} */
function hookTexts(input) {
  if (typeof input?.content === "string") {
    const before = existsSync(input.file_path) ? readFileSync(input.file_path, "utf8") : "";
    return { before, after: input.content };
  }
  if (Array.isArray(input?.edits)) return joinEdits(input.edits);
  if (typeof input?.new_string === "string") return joinEdits([input]);
  return null;
}

function runHook() {
  const payload = readStdin(readFileSync(0, "utf8"));
  const input = payload?.tool_input;
  if (typeof input?.file_path !== "string" || !insideProject(input.file_path)) return 0;
  const texts = hookTexts(input);
  if (texts === null) return 0;
  const deny = loadDenyList();
  if (deny === null) process.stderr.write(`禁止語の一覧がありません（${listPath()}）。出どころと日付だけを見ます。\n`);
  const hits = added(tally(texts.after, input.file_path, deny ?? []), tally(texts.before, input.file_path, deny ?? []));
  if (hits.length === 0) return 0;
  process.stderr.write(
    `書き込みを止めました: ${input.file_path}\n${hits.map((h) => `  - ${h}`).join("\n")}\n` +
      "人の名前・社内の呼び名・誰が言ったかは書かず、なぜそうしたかを書いてください。\n",
  );
  return 2;
}

/** @param {readonly string[]} args */
function git(args) {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
}

/** @typedef {{ file: string; line: number; text: string; hunk: number; sign: "+" | "-" }} DiffLine */

/** @param {string} diff @returns {DiffLine[]} */
function diffLines(diff) {
  /** @type {DiffLine[]} */
  const out = [];
  let file = "";
  let line = 0;
  let hunk = 0;
  for (const raw of diff.split("\n")) {
    if (raw.startsWith("+++ ")) file = raw.slice(4).replace(/^b\//, "");
    else if (raw.startsWith("--- ")) continue;
    else if (raw.startsWith("@@ ")) {
      line = Number(/\+(\d+)/.exec(raw)?.[1] ?? 0);
      hunk++;
    } else if (raw.startsWith("+")) out.push({ file, line: line++, text: raw.slice(1), hunk, sign: "+" });
    else if (raw.startsWith("-")) out.push({ file, line, text: raw.slice(1), hunk, sign: "-" });
  }
  return out;
}

/** @param {string} diff */
function addedLines(diff) {
  return diffLines(diff).filter((l) => l.sign === "+");
}

/** @param {{ file: string; line: number; text: string }[]} lines @param {{ index: number; re: RegExp }[]} deny */
function lineFindings(lines, deny) {
  return lines.flatMap(({ file, line, text }) => {
    const hits = [...tally(text, file, deny).keys()];
    return hits.map((h) => `${file}:${line} ${h}`);
  });
}

/**
 * 型の注釈だけの行。この製品の JS は JSDoc で型を付けるので、型はコードの一部として扱う。
 * @param {string} text
 */
function typeOnly(text) {
  const body = text.replace(/^\s*(\/\*\*?|\*\/|\*|\/\/)?/, "").replace(/\*\/.*$/, "").trim();
  return body === "" || body.startsWith("@");
}

/** @param {DiffLine[]} lines 1 つの塊の、同じ向きの行だけ */
function countBlocks(lines) {
  /** @type {DiffLine[][]} */
  const blocks = [];
  /** @type {DiffLine | undefined} */
  let prev;
  for (const l of lines) {
    const comment = isComment(l.text, commentStyle(l.file));
    if (comment && prev !== undefined) blocks.at(-1)?.push(l);
    else if (comment) blocks.push([l]);
    prev = comment ? l : undefined;
  }
  return blocks.filter((b) => b.some((l) => !typeOnly(l.text))).length;
}

/**
 * 足したコメントを数える。差分の塊ごとに、足した数から消した数を引く。
 * 前からあるコメントの書き直しは差分では「足した行」に見えるが、新しいコメントではない。
 * @param {DiffLine[]} lines
 */
function countAddedComments(lines) {
  /** @type {Map<number, DiffLine[]>} */
  const byHunk = new Map();
  for (const l of lines) byHunk.set(l.hunk, [...(byHunk.get(l.hunk) ?? []), l]);
  let total = 0;
  for (const hunk of byHunk.values()) {
    const plus = countBlocks(hunk.filter((l) => l.sign === "+"));
    const minus = countBlocks(hunk.filter((l) => l.sign === "-"));
    total += Math.max(0, plus - minus);
  }
  return total;
}

function stagedDiff() {
  return git(["diff", "--cached", "--unified=0", "--no-color", "--no-ext-diff", "--diff-filter=ACMR"]);
}

function stagedLines() {
  return addedLines(stagedDiff());
}

/** @param {string[]} findings @param {string} where */
function report(findings, where) {
  if (findings.length === 0) return 0;
  process.stderr.write(`${where}で止めました:\n${findings.map((f) => `  - ${f}`).join("\n")}\n`);
  return 1;
}

function runStaged() {
  const deny = loadDenyList();
  if (deny === null) process.stderr.write(`禁止語の一覧がありません（${listPath()}）。push の前で止まります。\n`);
  return report(lineFindings(stagedLines(), deny ?? []), "commit の前");
}

/** @param {string} text */
function messageLines(text) {
  return text.split(/\r?\n/).filter((l) => !l.startsWith("#"));
}

/** @param {string[]} lines */
function intentCount(lines) {
  const head = lines.findIndex((l) => INTENT_HEAD_RE.test(l.trim()));
  if (head < 0) return null;
  let n = 0;
  for (const l of lines.slice(head + 1)) {
    if (!l.startsWith("- ")) break;
    n++;
  }
  return n;
}

/** @param {string[]} lines @param {{ index: number; re: RegExp }[]} deny */
function messageFindings(lines, deny) {
  const findings = [];
  for (const { index, re } of deny) if (lines.some((l) => re.test(l))) findings.push(`禁止語 #${index}`);
  if (lines.some((l) => SOURCE_RE.test(l))) findings.push("出どころ（〜の指示・依頼・要望・指摘）は理由になりません");
  const body = lines.slice(1).filter((l) => l.trim() !== "" && !TRAILER_RE.test(l));
  if (body.length === 0) findings.push("本文がありません。何をしたかだけでなく、なぜ要るかを書いてください");
  return findings;
}

/** @param {string} file */
function runMsg(file) {
  if (existsSync(join(git(["rev-parse", "--git-dir"]).trim(), "MERGE_HEAD"))) return 0;
  const lines = messageLines(readFileSync(file, "utf8"));
  const findings = messageFindings(lines, loadDenyList() ?? []);
  const comments = countAddedComments(diffLines(stagedDiff()));
  const intents = intentCount(lines);
  if (comments > 0 && intents !== comments) {
    findings.push(
      `足したコメントが ${comments} つあります。本文に「コメントの意図:」の節を置き、` +
        `1 つごとに「- ファイル「コメント」→ なぜ要るか」を 1 行ずつ書いてください（いまは ${intents ?? 0} 行）`,
    );
  }
  return report(findings, "commit の文");
}

/** @param {string} base @param {string} head */
function runPush(base, head) {
  const deny = loadDenyList();
  if (deny === null || deny.length === 0) {
    process.stderr.write(`禁止語の一覧が無いか空です（${listPath()}）。空のまま通すと、検査が無いのと同じになります。\n`);
    return 1;
  }
  const findings = lineFindings(addedLines(git(["diff", "--unified=0", "--no-color", "--no-ext-diff", base, head])), deny);
  for (const sha of git(["rev-list", `${base}..${head}`]).split("\n").filter(Boolean)) {
    const lines = messageLines(git(["log", "-1", "--format=%B", sha]));
    for (const { index, re } of deny) {
      if (lines.some((l) => re.test(l))) findings.push(`${sha.slice(0, 8)} の文 禁止語 #${index}`);
    }
  }
  return report(findings, "push の前");
}

const [mode, a, b] = process.argv.slice(2);
const MODES = {
  hook: () => runHook(),
  staged: () => runStaged(),
  msg: () => runMsg(a ?? ".git/COMMIT_EDITMSG"),
  push: () => runPush(a ?? "@{u}", b ?? "HEAD"),
};
const action = MODES[/** @type {keyof typeof MODES} */ (mode)];
if (action === undefined) {
  process.stderr.write("使い方: write-guard.mjs hook | staged | msg <file> | push <base> <head>\n");
  process.exit(64);
}
process.exit(action());
