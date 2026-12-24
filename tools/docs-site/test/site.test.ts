import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { PAGES } from "../src/pages.js";
import { renderMarkdown } from "../src/render.js";
import { renderIndex, renderPage } from "../src/template.js";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const read = (src: string) => readFileSync(resolve(repoRoot, src), "utf8");

describe("renderMarkdown", () => {
  it("gives headings the ids GitHub gives them, and lists the ## ones for the side menu", () => {
    const { html, toc } = renderMarkdown("# 題\n\n## `rail-colors`\n\n### 細かい所\n", "docs/x.md", []);
    expect(html).toContain('<h2 id="rail-colors">');
    expect(html).toContain('<h3 id="細かい所">');
    expect(toc).toEqual([{ id: "rail-colors", text: "rail-colors" }]);
  });

  // axe の serious（aria-hidden-focus）: 読み上げから隠したリンクに Tab で止まると、名前の無い所に焦点が行く
  it("gives the heading link a name instead of hiding it from screen readers", () => {
    const { html } = renderMarkdown("# 題\n\n## 使い方\n", "docs/x.md", []);
    expect(html).not.toContain('aria-hidden="true"');
    expect(html).toContain('aria-label="「使い方」の節へのリンク"');
  });

  // axe の serious（scrollable-region-focusable）: 横に流れるコードを、キーボードで送れるようにする
  it("lets the keyboard reach code blocks that scroll sideways", () => {
    const { html } = renderMarkdown("# 題\n\n```sh\npnpm add @mmj-map/elements\n```\n", "docs/x.md", []);
    expect(html).toContain('<pre tabindex="0">');
  });

  it("lets the keyboard reach tables that scroll sideways", () => {
    const { html } = renderMarkdown("# 題\n\n| 属性 | 意味 |\n|---|---|\n| a | b |\n", "docs/x.md", []);
    expect(html).toContain('<table tabindex="0">');
  });

  it("drops the first # heading (the page frame shows the title once)", () => {
    expect(renderMarkdown("# 題\n\n本文\n", "docs/x.md", []).html).not.toContain("題");
  });

  it("shows tag names written in the text instead of turning them into elements", () => {
    const { html } = renderMarkdown("地図は <mmj-map> に置きます。\n\n<script>alert(1)</script>\n", "docs/x.md", []);
    expect(html).toContain("&lt;mmj-map&gt;");
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<mmj-map>");
  });

  it("rewrites links to other documents in the site", () => {
    const pages = [{ src: "docs/tiles/README.md", out: "tiles.html" }];
    expect(renderMarkdown("[作り方](../tiles/README.md#切り出す)", "docs/elements/README.md", pages).html).toContain(
      'href="tiles.html#切り出す"',
    );
  });
});

/** 頁の中の `#…` と `○○.html#…` のリンクを、行き先の頁と id に分ける */
function anchorsIn(html: string, self: string): { page: string; id: string; href: string }[] {
  const found = [];
  for (const [, href = ""] of html.matchAll(/ href="([^"]+)"/g)) {
    const m = /^([a-z0-9-]+\.html)?#(.+)$/.exec(href);
    if (m) found.push({ page: m[1] ?? self, id: decodeURIComponent(m[2] ?? ""), href });
  }
  return found;
}

const idsOf = (html: string) => new Set([...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));

describe("the documents on the site", () => {
  const rendered = new Map(PAGES.map((p) => [p.out, renderMarkdown(read(p.src), p.src, PAGES).html]));

  it("all exist (a renamed document would otherwise drop out of the site silently)", () => {
    for (const page of PAGES) expect(existsSync(resolve(repoRoot, page.src)), page.src).toBe(true);
    expect(new Set(PAGES.map((p) => p.out)).size).toBe(PAGES.length);
  });

  it("only link to headings that exist (in the same page or another page of the site)", () => {
    const broken: string[] = [];
    for (const [out, html] of rendered) {
      for (const a of anchorsIn(html, out)) {
        if (!idsOf(rendered.get(a.page) ?? "").has(a.id)) broken.push(`${out} → ${a.href}`);
      }
    }
    expect(broken).toEqual([]);
  });

  it("never point back to a .md file inside the site (it would 404 on the demo site)", () => {
    for (const [out, html] of rendered) {
      expect([...html.matchAll(/ href="([^":]+\.md[^"]*)"/g)].map((m) => m[1]), out).toEqual([]);
    }
  });
});

describe("page frame", () => {
  const page = PAGES.find((p) => p.out === "elements.html");
  if (!page) throw new Error("elements.html がありません");
  const html = renderPage(page, { html: "<p>本文</p>", toc: [{ id: "a", text: "A" }] }, PAGES);

  it("marks the current page in the menu and links every page", () => {
    expect(html).toContain('<a href="./elements.html" aria-current="page">');
    for (const p of PAGES) expect(html).toContain(`href="./${p.out}"`);
  });

  it("escapes the summary, which names <mmj-map>", () => {
    expect(html).toContain("&lt;mmj-map&gt;");
    expect(html).not.toMatch(/<mmj-map>/);
  });

  it("uses the demo's frame and says where the page comes from", () => {
    expect(html).toContain('href="../demo.css"');
    expect(html).toContain("https://github.com/meta-taro/mmj-map/blob/develop/docs/elements/README.md");
    expect(html).toContain('<link rel="canonical" href="https://meta-taro.github.io/mmj-map/docs/elements.html">');
  });

  it("counts page views like the demo pages (only the page address is sent)", () => {
    expect(html).toContain('<script type="module" src="../analytics.js"></script>');
    expect(renderIndex(PAGES)).toContain('<script type="module" src="../analytics.js"></script>');
  });

  it("tells search the language, that it may be indexed, and what the page is", () => {
    const url = "https://meta-taro.github.io/mmj-map/docs/elements.html";
    expect(html).toContain(`<link rel="alternate" hreflang="ja" href="${url}">`);
    expect(html).toContain(`<link rel="alternate" hreflang="x-default" href="${url}">`);
    expect(html).toContain('<meta name="robots" content="index, follow, max-image-preview:large">');
    const block = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "{}";
    const data = JSON.parse(block) as { "@type"?: string; url?: string; name?: string };
    expect(data["@type"]).toBe("TechArticle");
    expect(data.url).toBe(url);
    expect(data.name).toBe(/<title>(.*?)<\/title>/.exec(html)?.[1]);
  });

  it("shares with the site's card", () => {
    expect(html).toContain('<meta property="og:image" content="https://meta-taro.github.io/mmj-map/og.png">');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
  });

  it("lists every page on the index", () => {
    const index = renderIndex(PAGES);
    for (const p of PAGES) expect(index).toContain(`href="./${p.out}"`);
  });
});

describe("links from the demo into the documents", () => {
  it("only point at pages the site makes (asset-check cannot see them: they are made at deploy)", () => {
    const demo = resolve(repoRoot, "apps/demo");
    const made = new Set(["", "index.html", ...PAGES.map((p) => p.out)]);
    const broken: string[] = [];
    let seen = 0;
    for (const name of readdirSync(demo).filter((n) => n.endsWith(".html"))) {
      for (const [, path = ""] of readFileSync(resolve(demo, name), "utf8").matchAll(/href="\.\/docs\/([^"#]*)/g)) {
        seen++;
        if (!made.has(path)) broken.push(`${name} → ./docs/${path}`);
      }
    }
    expect(broken).toEqual([]);
    expect(seen).toBeGreaterThan(0);
  });
});
