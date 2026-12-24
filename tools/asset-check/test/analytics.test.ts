import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// @ts-expect-error 公開デモの素の JS（型の宣言を持たない）
import { pageAddress } from "../../../apps/demo/analytics.js";

const demo = resolve(dirname(fileURLToPath(import.meta.url)), "../../../apps/demo");
const address = pageAddress as (href: string) => string;

/**
 * 公開デモの解析で送る頁の場所（decisions.md の D-047）。
 * **頁の住所だけを送り、`?` と `#` の先（見本の選び方・地図の位置）は送らない。**
 */
describe("解析へ送る頁の場所", () => {
  it("`?` の先を外す（選んだ見本や店を送らない）", () => {
    expect(address("https://meta-taro.github.io/mmj-map/floor.html?sample=457")).toBe(
      "https://meta-taro.github.io/mmj-map/floor.html",
    );
    expect(address("https://meta-taro.github.io/mmj-map/shops.html?shop=a12&x=1")).toBe(
      "https://meta-taro.github.io/mmj-map/shops.html",
    );
  });

  it("`#` の先を外す（地図の倍率・緯度・経度を送らない）", () => {
    expect(address("https://meta-taro.github.io/mmj-map/plain.html#15/35.68/139.76")).toBe(
      "https://meta-taro.github.io/mmj-map/plain.html",
    );
  });

  it("住所として読めないものは空にする（そのまま送らない）", () => {
    expect(address("not a url")).toBe("");
  });
});

describe("解析を入れる頁", () => {
  const pages = readdirSync(demo).filter((name) => name.endsWith(".html"));
  const html = (name: string) => readFileSync(join(demo, name), "utf8");
  const indexed = pages.filter((name) => !html(name).includes('name="robots" content="noindex"'));

  it("索引に載せる頁は全部、解析を読み込む（1 頁だけ入れ忘れると、その頁の数が 0 に見える）", () => {
    expect(indexed.length).toBeGreaterThanOrEqual(29);
    const missing = indexed.filter((name) => !html(name).includes('<script type="module" src="./analytics.js"></script>'));
    expect(missing).toEqual([]);
  });

  it("解析の口は頁の表示だけを送る（独自のイベントを足さない）", () => {
    const source = readFileSync(join(demo, "analytics.js"), "utf8");
    expect(source).not.toMatch(/gtag\(\s*["']event["']/);
    expect(source).toContain("page_location");
    // gtag が自分で送るもの以外にも住所を効かせる（gtag 自身の送信は解析の側の設定で外す・D-047）
    expect(source).toMatch(/gtag\(\s*["']set["']\s*,\s*page\s*\)/);
  });
});

/** 頁の正規の URL */
const canonical = (text: string) => /<link rel="canonical" href="([^"]+)">/.exec(text)?.[1];

/**
 * 検索に頁ごとの中身を伝える印。**どれも正規の URL（canonical）と同じ住所を指す**。
 * 住所が食い違うと、検索はどちらが本物か決められず、両方を落とすことがある。
 */
describe("検索に向けた頁の印", () => {
  const pages = readdirSync(demo).filter((name) => name.endsWith(".html"));
  const html = (name: string) => readFileSync(join(demo, name), "utf8");
  const indexed = pages.filter((name) => !html(name).includes('name="robots" content="noindex"'));

  it("索引に載せる頁は全部、正規の URL を持つ", () => {
    expect(indexed.filter((name) => canonical(html(name)) === undefined)).toEqual([]);
  });

  it("言語の印（hreflang の ja と x-default）が正規の URL を指す", () => {
    const wrong = indexed.filter((name) => {
      const text = html(name);
      const url = canonical(text);
      return (
        !text.includes(`<link rel="alternate" hreflang="ja" href="${url}">`) ||
        !text.includes(`<link rel="alternate" hreflang="x-default" href="${url}">`)
      );
    });
    expect(wrong).toEqual([]);
  });

  it("robots の meta で、索引に載せてよいことと、大きな絵を出してよいことを伝える", () => {
    const missing = indexed.filter(
      (name) => !html(name).includes('<meta name="robots" content="index, follow, max-image-preview:large">'),
    );
    expect(missing).toEqual([]);
  });

  it("頁ごとに自分の共有カード（og/頁の名前.jpg・1200×630）を指す。トップだけは製品のカード", () => {
    const wrong = indexed.filter((name) => {
      const text = html(name);
      const card = name === "index.html" ? "og.png" : `og/${name.replace(/\.html$/, "")}.jpg`;
      const url = `https://meta-taro.github.io/mmj-map/${card}`;
      return (
        !text.includes(`<meta property="og:image" content="${url}">`) ||
        !text.includes(`<meta name="twitter:image" content="${url}">`) ||
        !text.includes('<meta name="twitter:card" content="summary_large_image">') ||
        !text.includes('<meta property="og:image:width" content="1200">') ||
        !/<meta property="og:image:alt" content="[^"]+">/.test(text)
      );
    });
    expect(wrong).toEqual([]);
  });

  it("頁ごとの構造化データ（JSON-LD）が、正規の URL と頁の題を持つ", () => {
    const wrong = indexed.filter((name) => {
      const text = html(name);
      const blocks = [...text.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(
        (match) => JSON.parse(match[1] ?? "{}") as { url?: string; name?: string },
      );
      return !blocks.some((block) => block.url === canonical(text) && typeof block.name === "string");
    });
    expect(wrong).toEqual([]);
  });
});
