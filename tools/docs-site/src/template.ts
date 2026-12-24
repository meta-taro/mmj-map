import type { Page } from "./pages.js";
import { escapeHtml, type Rendered } from "./render.js";

/**
 * 頁の枠。**デモの頁と同じ枠（`demo.css` の site-header / site-nav）を使う。**
 * 文書だけ別の見た目にすると、同じ製品の頁に見えない。
 *
 * 文書の頁は `docs/` の下に並ぶので、デモの資産は `../` から読む。
 */
const SITE = "https://meta-taro.github.io/mmj-map/";
const REPO_BLOB = "https://github.com/meta-taro/mmj-map/blob/develop/";

/**
 * 検索に頁の中身を伝える構造化データ。
 */
function articleData(title: string, description: string, url: string): string {
  const data = {
    "@context": "https://schema.org",
    "@type": "TechArticle",
    name: title,
    headline: title,
    description,
    url,
    inLanguage: "ja",
    isPartOf: { "@type": "WebSite", name: "MMJ", url: SITE },
    about: { "@type": "SoftwareApplication", name: "MMJ", url: SITE },
  };
  // `<` を \u003c に直す（`</script>` で頁の解釈が切れず、本文の `<mmj-map>` も要素に見えない）
  return JSON.stringify(data, null, 2).replaceAll("<", "\\u003c");
}

function head(title: string, description: string, path: string): string {
  const t = escapeHtml(title);
  const d = escapeHtml(description);
  const url = `${SITE}${path}`;
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<!-- 頁の表示だけを数える（送るのは頁の住所だけ。決めたことは docs/decisions.md） -->
<script type="module" src="../analytics.js"></script>
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t}</title>
<meta name="description" content="${d}">
<meta property="og:type" content="article">
<meta property="og:title" content="${t}">
<meta property="og:description" content="${d}">
<meta property="og:site_name" content="MMJ">
<meta property="og:locale" content="ja_JP">
<meta property="og:url" content="${url}">
<!-- 文書には地図の画面が無いので、共有のカードはトップと同じ 1 枚 -->
<meta property="og:image" content="${SITE}og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="MMJ の地図のカード。大阪市街の暗色の地図に、製品の名前が書かれている">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${SITE}og.png">
<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="ja" href="${url}">
<link rel="alternate" hreflang="x-default" href="${url}">
<meta name="robots" content="index, follow, max-image-preview:large">
<script type="application/ld+json">
${articleData(title, description, url)}
</script>
<link rel="icon" href="../favicon.svg">
<link rel="stylesheet" href="../demo.css">
<link rel="stylesheet" href="../docs.css">
</head>`;
}

function nav(pages: readonly Page[], current: string): string {
  const link = (href: string, label: string) =>
    `    <a href="./${href}"${href === current ? ' aria-current="page"' : ""}>${escapeHtml(label)}</a>`;
  return `  <nav class="site-nav" aria-label="文書の一覧">
    <a href="../index.html">デモへ</a>
${link("index.html", "文書の目次")}
${pages.map((p) => link(p.out, p.title)).join("\n")}
  </nav>`;
}

function toc(rendered: Rendered): string {
  if (rendered.toc.length === 0) return "";
  const items = rendered.toc.map((e) => `      <li><a href="#${e.id}">${escapeHtml(e.text)}</a></li>`).join("\n");
  // **狭い画面では畳み、広い画面では開いたまま横に置く。**同じ目次を 2 つ書き、幅で片方だけ見せる
  // （details の開き具合は CSS で幅ごとに変えられない。開いたままだと携帯の最初の画面が目次で埋まる）
  return `  <nav class="doc-toc" aria-label="この頁の目次">
    <details class="doc-toc-narrow">
      <summary>この頁の目次（${rendered.toc.length}）</summary>
      <ol>
${items}
      </ol>
    </details>
    <div class="doc-toc-wide">
      <p>この頁の目次</p>
      <ol>
${items}
      </ol>
    </div>
  </nav>`;
}

export function renderPage(page: Page, rendered: Rendered, pages: readonly Page[]): string {
  return `${head(`${page.title} — MMJ の文書`, page.summary, `docs/${page.out}`)}
<body class="doc-page">

<a class="skip-link" href="#main">本文へ飛ぶ</a>

<header class="site-header">
  <h1>${escapeHtml(page.title)}</h1>
  <p>${escapeHtml(page.summary)}</p>
${nav(pages, page.out)}
</header>

<div class="doc-layout">
${toc(rendered)}
  <main id="main" class="doc">
${rendered.html}
    <p class="doc-source">この頁は <a href="${REPO_BLOB}${page.src}" rel="noopener">${escapeHtml(page.src)}</a> から作っています。直すときはそちらを直してください。</p>
  </main>
</div>

</body>
</html>
`;
}

export function renderIndex(pages: readonly Page[]): string {
  const items = pages
    .map(
      (p) => `      <li>
        <a href="./${p.out}">${escapeHtml(p.title)}</a>
        <p>${escapeHtml(p.summary)}</p>
      </li>`,
    )
    .join("\n");
  return `${head("文書 — MMJ", "MMJ（API キーもタイルサーバーも要らない日本の地図部品）の使い方と、決めたことの文書。", "docs/")}
<body class="doc-page">

<a class="skip-link" href="#main">本文へ飛ぶ</a>

<header class="site-header">
  <h1>文書</h1>
  <p>MMJ の使い方と、決めたこと。動くものは<a href="../index.html">デモ</a>で見られます。</p>
${nav(pages, "index.html")}
</header>

<div class="doc-layout">
  <main id="main" class="doc">
    <ol class="doc-index">
${items}
    </ol>
  </main>
</div>

</body>
</html>
`;
}
