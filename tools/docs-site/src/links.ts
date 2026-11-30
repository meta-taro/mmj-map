import { posix } from "node:path";

/**
 * 文書の中のリンクを、公開の頁で辿れる形に直す。**ここは純粋関数だけ。**
 *
 * 文書は GitHub で読まれる前提で書いてある（`../tiles/README.md` のような相対リンク）。
 * そのまま HTML にすると、デモの頁の上では**全部 404 になる**。
 *
 * - サイトに載せた文書 → その頁（見出しの `#…` は残す）
 * - 載せていないファイル → GitHub の頁（画像は生のファイル）
 * - よそのサイト → そのまま
 */
export interface PageRef {
  /** リポジトリの根からの道（`docs/elements/README.md`） */
  readonly src: string;
  /** 出す頁の名前（`elements.html`）。すべて同じ階層に並べる */
  readonly out: string;
}

const REPO = "meta-taro/mmj-map";
const BRANCH = "develop";
const BLOB = `https://github.com/${REPO}/blob/${BRANCH}/`;
const TREE = `https://github.com/${REPO}/tree/${BRANCH}/`;
const RAW = `https://raw.githubusercontent.com/${REPO}/${BRANCH}/`;
const IMAGE = /\.(png|jpe?g|gif|svg|webp)$/i;

function splitHash(href: string): [string, string] {
  const i = href.indexOf("#");
  return i < 0 ? [href, ""] : [href.slice(0, i), href.slice(i)];
}

/**
 * @param href 文書に書いてあるリンク
 * @param from そのリンクが書いてある文書（リポジトリの根から）
 * @param pages サイトに載せる文書
 */
export function rewriteHref(href: string, from: string, pages: readonly PageRef[]): string {
  if (href.startsWith("#")) return href;
  if (href.startsWith(BLOB)) {
    const [path, hash] = splitHash(href.slice(BLOB.length));
    const page = pages.find((p) => p.src === path);
    return page ? page.out + hash : href;
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return href;

  const [path, hash] = splitHash(href);
  const resolved = posix.normalize(posix.join(posix.dirname(from), path));
  const page = pages.find((p) => p.src === resolved);
  if (page) return page.out + hash;
  if (IMAGE.test(resolved)) return RAW + resolved;
  // posix.normalize は末尾の / を残す。フォルダは GitHub では tree の頁になる
  if (path.endsWith("/")) return TREE + resolved + hash;
  return BLOB + resolved + hash;
}

/**
 * 見出しの id を、**GitHub と同じ規則で**作る。
 * 文書の中のリンク（`#rail-colors`・`#海岸線と県境だけを取り出す`）は GitHub の id で書いてあるので、
 * 違う規則で付けると、頁の中のリンクが黙って効かなくなる。
 *
 * 規則: 小文字にする → 文字・数字・`-`・`_`・空白以外を消す → 空白を `-` にする。
 * 同じ id が 2 度目なら `-1`、3 度目なら `-2` を付ける。
 */
export function slugger(): (text: string) => string {
  const seen = new Map<string, number>();
  return (text: string) => {
    const base = text
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, "")
      .replace(/ /g, "-");
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}-${count}`;
  };
}
