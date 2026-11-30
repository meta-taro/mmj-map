import { describe, expect, it } from "vitest";

import { rewriteHref, slugger } from "../src/links.js";

const PAGES = [
  { src: "docs/elements/README.md", out: "elements.html" },
  { src: "docs/tiles/README.md", out: "tiles.html" },
  { src: "docs/tiles/inspect.md", out: "tile-inspect.html" },
  { src: "styles/README.md", out: "styles.html" },
];

describe("rewriteHref", () => {
  it("turns a link to another document in the site into the page next to it", () => {
    expect(rewriteHref("../tiles/README.md", "docs/elements/README.md", PAGES)).toBe("tiles.html");
    expect(rewriteHref("inspect.md", "docs/tiles/README.md", PAGES)).toBe("tile-inspect.html");
    expect(rewriteHref("../../styles/README.md", "docs/elements/README.md", PAGES)).toBe("styles.html");
  });

  it("keeps the heading the link points at", () => {
    expect(rewriteHref("../tiles/README.md#切り出す", "docs/elements/README.md", PAGES)).toBe("tiles.html#切り出す");
    expect(rewriteHref("#rail-colors", "docs/elements/README.md", PAGES)).toBe("#rail-colors");
  });

  it("reads a GitHub link to a document in the site as that page (the changelog links that way)", () => {
    expect(
      rewriteHref(
        "https://github.com/meta-taro/mmj-map/blob/develop/docs/elements/README.md#rail-colors",
        "docs/install/ja.md",
        PAGES,
      ),
    ).toBe("elements.html#rail-colors");
  });

  it("sends files that are not in the site to GitHub, so the link does not 404 on the demo site", () => {
    expect(rewriteHref("../../LICENSES.md", "docs/elements/README.md", PAGES)).toBe(
      "https://github.com/meta-taro/mmj-map/blob/develop/LICENSES.md",
    );
    expect(rewriteHref("../../styles/", "docs/elements/README.md", PAGES)).toBe(
      "https://github.com/meta-taro/mmj-map/tree/develop/styles/",
    );
  });

  it("serves images from GitHub's raw files (a blob URL is an HTML page, not the image)", () => {
    expect(rewriteHref("../screenshots/a.jpg", "docs/elements/README.md", PAGES)).toBe(
      "https://raw.githubusercontent.com/meta-taro/mmj-map/develop/docs/screenshots/a.jpg",
    );
  });

  it("leaves other sites and mail alone", () => {
    expect(rewriteHref("https://protomaps.com/", "docs/tiles/README.md", PAGES)).toBe("https://protomaps.com/");
    expect(rewriteHref("mailto:x@example.com", "docs/tiles/README.md", PAGES)).toBe("mailto:x@example.com");
  });
});

describe("slugger", () => {
  it("makes the same ids GitHub does, so links written for GitHub still land", () => {
    const slug = slugger();
    expect(slug("rail-colors")).toBe("rail-colors");
    expect(slug("海岸線と県境だけを取り出す")).toBe("海岸線と県境だけを取り出す");
    expect(slug("Install / 導入")).toBe("install--導入");
    expect(slug("D-041 川の名前は、川の線に沿わせて置く（2026-11-30）")).toBe("d-041-川の名前は川の線に沿わせて置く2026-11-30");
  });

  it("numbers repeated headings the way GitHub does", () => {
    const slug = slugger();
    expect([slug("例"), slug("例"), slug("例")]).toEqual(["例", "例-1", "例-2"]);
  });
});
