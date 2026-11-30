/**
 * docs/ の文書を、公開のデモと同じ場所で読める HTML にする。
 *
 *   pnpm docs:build                      # apps/demo/docs/ へ書く
 *   pnpm docs:build -- --out=some/dir    # 書き出し先を変える
 *
 * **出したものは git に入れない**（`apps/demo/docs/` は .gitignore 済み）。
 * 正本は Markdown のほうで、ここは公開のたびに作り直す（deploy の 1 段）。
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { PAGES } from "./pages.js";
import { renderMarkdown } from "./render.js";
import { renderIndex, renderPage } from "./template.js";

const repoRoot = resolve(fileURLToPath(new URL("../../..", import.meta.url)));
const outArg = process.argv.slice(2).find((a) => a.startsWith("--out="));
const outDir = resolve(repoRoot, outArg?.slice("--out=".length) ?? "apps/demo/docs");

mkdirSync(outDir, { recursive: true });
for (const page of PAGES) {
  const markdown = readFileSync(resolve(repoRoot, page.src), "utf8");
  writeFileSync(resolve(outDir, page.out), renderPage(page, renderMarkdown(markdown, page.src, PAGES), PAGES));
}
writeFileSync(resolve(outDir, "index.html"), renderIndex(PAGES));
console.log(`文書の頁: ${PAGES.length + 1} 枚 → ${outDir}`);
