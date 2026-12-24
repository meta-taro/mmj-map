import { Marked, type Tokens } from "marked";

import { rewriteHref, slugger, type PageRef } from "./links.js";

/**
 * Markdown の文書 1 つを、頁の本文（HTML）と目次にする。
 *
 * - 見出しに **GitHub と同じ id** を付ける（文書の中の `#…` リンクがそのまま効く）
 * - リンクは `rewriteHref` で、サイトの頁か GitHub へ向け直す
 * - **文書に生で書かれた HTML は、文字として出す。**文書には `<mmj-map>` のような
 *   部品の名前が地の文に出てくる。HTML として通すと、その語が画面から消える
 * - 最初の `#` 見出しは落とす（頁の題は枠の側で出す。2 つ並べない）
 */
export interface TocEntry {
  readonly id: string;
  readonly text: string;
}

export interface Rendered {
  readonly html: string;
  /** `##` の見出し。頁の横に並べる目次 */
  readonly toc: readonly TocEntry[];
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** 描いた HTML から字だけを取る（id と目次は字から作る） */
function plainText(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

type Inline = { parser: { parseInline: (tokens: Tokens.Generic[]) => string } };

export function renderMarkdown(markdown: string, src: string, pages: readonly PageRef[]): Rendered {
  const slug = slugger();
  const toc: TocEntry[] = [];
  let droppedTitle = false;

  const marked = new Marked({
    gfm: true,
    renderer: {
      heading(this: Inline, token: Tokens.Heading) {
        const inner = this.parser.parseInline(token.tokens);
        if (token.depth === 1 && !droppedTitle) {
          droppedTitle = true;
          return "";
        }
        const text = plainText(inner);
        const id = escapeHtml(slug(text));
        if (token.depth === 2) toc.push({ id, text });
        const h = `h${token.depth}`;
        // **読み上げから隠さず、名前を付ける。**隠したリンクにも Tab で止まるので、名前の無い所に焦点が行く（axe の aria-hidden-focus）
        const label = escapeHtml(`「${text}」の節へのリンク`);
        return `<${h} id="${id}"><a class="doc-anchor" href="#${id}" aria-label="${label}">#</a>${inner}</${h}>\n`;
      },
      link(this: Inline, token: Tokens.Link) {
        const href = rewriteHref(token.href, src, pages);
        const external = /^https?:/.test(href) ? ' rel="noopener"' : "";
        const title = token.title ? ` title="${escapeHtml(token.title)}"` : "";
        return `<a href="${escapeHtml(href)}"${title}${external}>${this.parser.parseInline(token.tokens)}</a>`;
      },
      image(token: Tokens.Image) {
        const href = rewriteHref(token.href, src, pages);
        return `<img src="${escapeHtml(href)}" alt="${escapeHtml(token.text)}" loading="lazy">`;
      },
      html(token: Tokens.HTML | Tokens.Tag) {
        return escapeHtml(token.text);
      },
    },
  });

  // **横に流れるコードの枠と表に、キーボードで届くようにする**（axe の scrollable-region-focusable）
  const html = marked
    .parse(markdown, { async: false })
    .replaceAll("<pre>", '<pre tabindex="0">')
    .replaceAll("<table>", '<table tabindex="0">');
  return { html, toc };
}
