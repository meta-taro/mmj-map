/**
 * `.github/scripts/write-guard.mjs` を実物のまま走らせて、止める・通すを固定する。
 *
 * 禁止語の一覧は、テストのたびに使い捨ての語で作る。本物の一覧は人の名前そのもので、
 * リポに置くと一覧が漏れ口になるため。
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { isolatedEnv, makeRepo, type Fixture } from "./helpers.js";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const GUARD = join(repoRoot, ".github/scripts/write-guard.mjs");

const WORD = ["zz", "secretname"].join("");
const CLEAN_BODY = "地図の読み込みを待たずに描くと、白い枠が一瞬出るため。";

interface Run {
  readonly status: number;
  readonly output: string;
}

let cleanups: (() => void)[] = [];
afterEach(() => {
  for (const c of cleanups) c();
  cleanups = [];
});

function denyFile(words: readonly string[]): string {
  const dir = mkdtempSync(join(tmpdir(), "mmj-deny-"));
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "deny-words.txt");
  writeFileSync(path, words.map((w) => `${w}\n`).join(""), "utf8");
  return path;
}

function repo(): Fixture {
  const f = makeRepo();
  cleanups.push(() => f.cleanup());
  return f;
}

function run(args: readonly string[], opts: { cwd: string; input?: string; list?: string }): Run {
  const r = spawnSync("node", [GUARD, ...args], {
    cwd: opts.cwd,
    encoding: "utf8",
    input: opts.input ?? "",
    env: isolatedEnv({
      MMJ_DENY_WORDS_FILE: opts.list ?? denyFile([WORD]),
      CLAUDE_PROJECT_DIR: opts.cwd,
    }),
  });
  return { status: r.status ?? -1, output: `${r.stdout ?? ""}${r.stderr ?? ""}` };
}

function hook(cwd: string, tool: string, input: Record<string, unknown>): Run {
  return run(["hook"], { cwd, input: JSON.stringify({ tool_name: tool, tool_input: input }) });
}

function stage(f: Fixture, path: string, body: string): void {
  f.write(path, body);
  execFileSync("git", ["add", path], { cwd: f.dir, env: isolatedEnv() });
}

function message(f: Fixture, text: string): Run {
  const path = join(f.dir, ".git", "COMMIT_EDITMSG");
  writeFileSync(path, text, "utf8");
  return run(["msg", path], { cwd: f.dir });
}

describe("書き込み前のフック", () => {
  it("禁止語を書こうとしたら止め、語そのものは出さない", () => {
    const f = repo();
    const r = hook(f.dir, "Write", { file_path: join(f.dir, "docs/a.md"), content: `担当は ${WORD} です\n` });
    expect(r.status).toBe(2);
    expect(r.output).toContain("#1");
    expect(r.output).not.toContain(WORD);
  });

  it("禁止語が無ければ通す", () => {
    const f = repo();
    expect(hook(f.dir, "Write", { file_path: join(f.dir, "docs/a.md"), content: "地図の説明\n" }).status).toBe(0);
  });

  it("一覧は正規表現として読む", () => {
    const f = repo();
    const r = run(["hook"], {
      cwd: f.dir,
      list: denyFile(["example[.]corp"]),
      input: JSON.stringify({
        tool_name: "Write",
        tool_input: { file_path: join(f.dir, "a.md"), content: "x@example.corp\n" },
      }),
    });
    expect(r.status).toBe(2);
  });

  it("出どころを書いたコメントを止める", () => {
    const f = repo();
    const r = hook(f.dir, "Edit", {
      file_path: join(f.dir, "src/a.js"),
      old_string: "const a = 1;\n",
      new_string: "// 担当者の指示で 2 にした\nconst a = 2;\n",
    });
    expect(r.status).toBe(2);
    expect(r.output).toContain("出どころ");
  });

  it("日付だけのコメントを止める", () => {
    const f = repo();
    const r = hook(f.dir, "Write", { file_path: join(f.dir, "src/a.ts"), content: "/* 幅を直す（2026-12-25） */\n" });
    expect(r.status).toBe(2);
  });

  it("前からあるコメントを残したままの直しは通す", () => {
    const f = repo();
    const old = "// 担当者の指示で 2 にした\nconst a = 2;\n";
    const r = hook(f.dir, "Edit", {
      file_path: join(f.dir, "src/a.js"),
      old_string: old,
      new_string: old.replace("2;", "3;"),
    });
    expect(r.status).toBe(0);
  });

  it("文書の本文の「指摘」はコメントではないので通す", () => {
    const f = repo();
    const r = hook(f.dir, "Write", { file_path: join(f.dir, "docs/a.md"), content: "利用者の指摘を受けて直した\n" });
    expect(r.status).toBe(0);
  });

  it("まとめて直すときも、1 か所でも当たれば止める", () => {
    const f = repo();
    const r = hook(f.dir, "MultiEdit", {
      file_path: join(f.dir, "src/a.css"),
      edits: [
        { old_string: "a{}", new_string: "a{color:red}" },
        { old_string: "b{}", new_string: `b{} /* ${WORD} */` },
      ],
    });
    expect(r.status).toBe(2);
  });

  it("リポの外のファイルは見ない", () => {
    const f = repo();
    const outside = join(tmpdir(), "outside-note.md");
    expect(hook(f.dir, "Write", { file_path: outside, content: `${WORD}\n` }).status).toBe(0);
  });
});

describe("commit の前（足した行）", () => {
  it("禁止語を足した commit を止める", () => {
    const f = repo();
    f.commit("init\n\n最初の commit。", { "README.md": "hello\n" });
    stage(f, "docs/a.md", `${WORD}\n`);
    expect(run(["staged"], { cwd: f.dir }).status).toBe(1);
  });

  it("出どころを書いたコメントを足した commit を止める", () => {
    const f = repo();
    f.commit("init\n\n最初の commit。", { "README.md": "hello\n" });
    stage(f, "src/a.sh", "# 先方の依頼で足す\necho ok\n");
    expect(run(["staged"], { cwd: f.dir }).status).toBe(1);
  });

  it("何も当たらなければ通す", () => {
    const f = repo();
    f.commit("init\n\n最初の commit。", { "README.md": "hello\n" });
    stage(f, "docs/a.md", "地図\n");
    expect(run(["staged"], { cwd: f.dir }).status).toBe(0);
  });
});

describe("commit の文", () => {
  it("本文の無い commit を止める", () => {
    const f = repo();
    stage(f, "docs/a.md", "地図\n");
    const r = message(f, "docs: 地図の説明を足す\n");
    expect(r.status).toBe(1);
    expect(r.output).toContain("なぜ");
  });

  it("理由を書いた commit は通す", () => {
    const f = repo();
    stage(f, "docs/a.md", "地図\n");
    expect(message(f, `docs: 地図の説明を足す\n\n${CLEAN_BODY}\n`).status).toBe(0);
  });

  it("署名の行だけでは本文に数えない", () => {
    const f = repo();
    stage(f, "docs/a.md", "地図\n");
    expect(message(f, "docs: 足す\n\nCo-Authored-By: someone <noreply@example.com>\n").status).toBe(1);
  });

  it("禁止語の入った commit の文を止める", () => {
    const f = repo();
    stage(f, "docs/a.md", "地図\n");
    expect(message(f, `docs: 足す\n\n${WORD} が困っていたため。\n`).status).toBe(1);
  });

  it("出どころを理由にした commit の文を止める", () => {
    const f = repo();
    stage(f, "docs/a.md", "地図\n");
    expect(message(f, "docs: 足す\n\n担当者の指示で足す。\n").status).toBe(1);
  });

  it("コメントを足したのに意図の節が無ければ止める", () => {
    const f = repo();
    stage(f, "src/a.js", "// 0 を返すと地図が白くなるため 1 にする\nconst a = 1;\n");
    const r = message(f, `feat: 足す\n\n${CLEAN_BODY}\n`);
    expect(r.status).toBe(1);
    expect(r.output).toContain("コメントの意図:");
  });

  it("足したコメントの数と意図の行の数が合えば通す", () => {
    const f = repo();
    stage(f, "src/a.js", "// 0 を返すと地図が白くなるため\n// 1 にする\nconst a = 1;\n\n/* 外の仕様: 幅は 8 の倍数 */\n");
    const body = `feat: 足す\n\n${CLEAN_BODY}\n\nコメントの意図:\n- src/a.js「0 を返すと」→ 白くなる理由はコードから読めない\n- src/a.js「外の仕様」→ 8 の倍数は外の決まり\n`;
    expect(message(f, body).status).toBe(0);
  });

  it("数が合わなければ止める", () => {
    const f = repo();
    stage(f, "src/a.js", "// 一つ目\nconst a = 1;\n// 二つ目\n");
    const body = `feat: 足す\n\n${CLEAN_BODY}\n\nコメントの意図:\n- src/a.js「一つ目」→ 理由\n`;
    const r = message(f, body);
    expect(r.status).toBe(1);
    expect(r.output).toContain("2");
  });

  it("文字列の中のコメント記号はコメントに数えない", () => {
    const f = repo();
    stage(f, "src/a.ts", 'const s = "/* 幅を直す（2026-12-25） */";\nconst t = `a // 先方の依頼で b`;\n');
    expect(run(["staged"], { cwd: f.dir }).status).toBe(0);
    expect(message(f, `feat: 足す\n\n${CLEAN_BODY}\n`).status).toBe(0);
  });

  it("行の後ろに置いたコメントは数える", () => {
    const f = repo();
    stage(f, "src/a.ts", 'const s = "x"; // 先方の依頼で足す\n');
    expect(run(["staged"], { cwd: f.dir }).status).toBe(1);
  });

  it("前からあるコメントを書き直しただけなら、意図の節を求めない", () => {
    const f = repo();
    f.commit("init\n\n最初の commit。", { "src/a.js": "// 古い説明\nconst a = 1;\n" });
    stage(f, "src/a.js", "// 新しい説明\nconst a = 1;\n");
    expect(message(f, `refactor: 直す\n\n${CLEAN_BODY}\n`).status).toBe(0);
  });

  it("書き直しと一緒に新しいコメントを足したら、足した分だけ求める", () => {
    const f = repo();
    f.commit("init\n\n最初の commit。", { "src/a.js": "// 古い説明\nconst a = 1;\n" });
    stage(f, "src/a.js", "// 新しい説明\nconst a = 1;\n// 足した説明\nconst b = 2;\n");
    expect(message(f, `refactor: 直す\n\n${CLEAN_BODY}\n`).status).toBe(1);
    const body = `refactor: 直す\n\n${CLEAN_BODY}\n\nコメントの意図:\n- src/a.js「足した説明」→ 理由\n`;
    expect(message(f, body).status).toBe(0);
  });

  it("型だけを書いた JSDoc はコメントに数えない", () => {
    const f = repo();
    stage(f, "src/a.js", "/** @param {string} s */\nfunction a(s) {\n  /** @type {number[]} */\n  const n = [];\n}\n");
    expect(message(f, `feat: 足す\n\n${CLEAN_BODY}\n`).status).toBe(0);
  });

  it("説明の入った JSDoc は数える", () => {
    const f = repo();
    stage(f, "src/a.js", "/**\n * 0 を返すと地図が白くなる。\n * @param {string} s\n */\nfunction a(s) {}\n");
    expect(message(f, `feat: 足す\n\n${CLEAN_BODY}\n`).status).toBe(1);
  });

  it("文書だけの commit では意図の節を求めない", () => {
    const f = repo();
    stage(f, "docs/a.md", "# 見出し\n");
    expect(message(f, `docs: 足す\n\n${CLEAN_BODY}\n`).status).toBe(0);
  });
});

describe("push の前", () => {
  it("一覧が無ければ止める（空のまま緑にしない）", () => {
    const f = repo();
    const base = f.commit("init\n\n最初の commit。", { "README.md": "hello\n" });
    const head = f.commit("docs: 足す\n\n理由。", { "a.md": "x\n" });
    const r = run(["push", base, head], { cwd: f.dir, list: join(f.dir, "missing.txt") });
    expect(r.status).toBe(1);
    expect(r.output).toContain("一覧");
  });

  it("一覧が空でも止める", () => {
    const f = repo();
    const base = f.commit("init\n\n最初の commit。", { "README.md": "hello\n" });
    const head = f.commit("docs: 足す\n\n理由。", { "a.md": "x\n" });
    expect(run(["push", base, head], { cwd: f.dir, list: denyFile([]) }).status).toBe(1);
  });

  it("送る範囲の行か commit の文に禁止語があれば止める", () => {
    const f = repo();
    const base = f.commit("init\n\n最初の commit。", { "README.md": "hello\n" });
    const head = f.commit(`docs: 足す\n\n${WORD} のため。`, { "a.md": "x\n" });
    expect(run(["push", base, head], { cwd: f.dir }).status).toBe(1);
  });

  it("何も当たらなければ通す", () => {
    const f = repo();
    const base = f.commit("init\n\n最初の commit。", { "README.md": "hello\n" });
    const head = f.commit("docs: 足す\n\n理由。", { "a.md": "x\n" });
    expect(run(["push", base, head], { cwd: f.dir }).status).toBe(0);
  });
});
