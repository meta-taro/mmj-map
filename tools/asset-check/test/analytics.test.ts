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
