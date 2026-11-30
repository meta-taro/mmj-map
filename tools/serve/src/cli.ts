/**
 * 手元用の配信を立てる。
 *
 *   pnpm serve                              # 既定 8787、dist/tiles と styles と apps/demo を配る
 *   pnpm serve -- --port=9000
 *   pnpm serve -- --base=/mmj-map  # **公開先と同じ形で配る**
 *
 * `--base` を付けると、mount がまるごとその下へ移り、**base の外は 404 になる**。
 * GitHub Pages は `/<repo>/` の下に置かれるので、絶対パス参照の壊れ方を
 * 手元で再現できる。付けないと手元だけ通ってしまう（2026-09-21 にそれで壊した）。
 *
 * 出す URL を最後に表示する。**`tiles:check-range` にそのまま渡せる形**にしてある。
 */
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createStaticServer, type Mount } from "./server.js";
import { readBase, readNoTiles, readPort, withBasePath } from "./options.js";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

const argv = process.argv.slice(2);
const port = readPort(argv);
const base = readBase(argv);

const mounts: Mount[] = withBasePath(
  [
    { prefix: "/tiles", dir: resolve(repoRoot, "dist/tiles") },
    { prefix: "/styles", dir: resolve(repoRoot, "styles") },
    // **グリフを自前で配るため。**外（protomaps.github.io）を見ている限り、
    // 通信が無いところでラベルが出ない
    { prefix: "/glyphs", dir: resolve(repoRoot, "dist/glyphs") },
    // **MapLibre と pmtiles も自前で配る。**CDN を見ている限り、
    // 通信が無いところで**地図が 1 ピクセルも出ない**。
    // 手元では node_modules をそのまま配る（**コピーを 2 か所に置かないため**）。
    // 公開先では `deploy.yml` が同じ dist を `apps/demo/vendor/` へ複製する。
    // `raster.html` が重ねる見本。**実在のハザード・雨雲・地盤ではない**
    // （`tools/sample-raster` が作る格子。`dist/` なので commit されない）
    { prefix: "/sample-raster", dir: resolve(repoRoot, "dist/sample-raster") },
    { prefix: "/vendor/maplibre-gl", dir: resolve(repoRoot, "node_modules/maplibre-gl/dist") },
    { prefix: "/vendor/pmtiles", dir: resolve(repoRoot, "node_modules/pmtiles/dist") },
    // Web Components はビルドしない。**素の ESM をそのまま配る**（packages/elements/src）
    { prefix: "/elements", dir: resolve(repoRoot, "packages/elements/src") },
    // React から使う形（`react.html`）。これもビルドしない
    { prefix: "/react", dir: resolve(repoRoot, "packages/react/src") },
    // Vue から使う形（`vue.html`）。これもビルドしない
    { prefix: "/vue", dir: resolve(repoRoot, "packages/vue/src") },
    { prefix: "/", dir: resolve(repoRoot, "apps/demo") },
  ],
  base,
);

// **タイルを持たずに配る**（`pnpm smoke` 用）。配信元が無いときの姿をそのまま出す
const noTiles = readNoTiles(argv);

const tilesDir = resolve(repoRoot, "dist/tiles");
if (!noTiles && !existsSync(tilesDir)) {
  // 黙って空の配信を立てない。地図が白いのか配信が空なのか分からなくなる
  console.error(`タイルがありません: ${tilesDir}`);
  console.error("先に `pnpm tiles:extract -- kansai` を実行してください。");
  process.exit(1);
}

const region = argv.find((a) => !a.startsWith("--")) ?? "kansai";

// commit されている apps/demo/config.js は配信先が null のまま（Pages 上ではそれが事実）。
// 手元だけ、この配信自身を指す config を差し込む。**リポジトリのファイルは書き換えない。**
//
// **URL の組み立て方を deploy.yml と揃えてある**（document.baseURI 起点の相対）。
// ここだけ絶対パスで書くと、`--base` を付けても手元では通ってしまい、
// 再現したかった壊れ方が再現できない。
const devConfig = `// 開発用サーバーが差し込んだ設定。ファイルとしては存在しない。
window.MMJ_CONFIG = {
  tilesUrl: new URL('tiles/${region}.pmtiles', document.baseURI).href,
  glyphsUrl: null,
  styleUrl: new URL('styles/modern-dark.json', document.baseURI).href,
};
`;

const root = `http://localhost:${port}${base}/`;

// **`--no-tiles` では差し込まない。**リポジトリの config.js（配信元 null）が
// そのまま配られ、デモは地図の代わりに案内を出す＝公開前と同じ姿になる
const injected = noTiles
  ? {}
  : { [`${base}/config.js`]: { type: "text/javascript; charset=utf-8", body: devConfig } };

createStaticServer(mounts, injected).listen(port, () => {
  if (base !== "") console.log(`base path: ${base}  （この外は 404。公開先と同じ形です）`);
  console.log(`デモ:       ${root}`);
  if (noTiles) console.log("タイル:     配りません（--no-tiles）。地図の代わりに案内が出ます");
  else console.log(`タイル:     ${root}tiles/${region}.pmtiles`);
  console.log(`スタイル:   ${root}styles/modern-dark.json`);
  console.log(`部品の例:   ${root}elements.html`);
  console.log(`建物を立てる: ${root}3d.html`);
  console.log(`点のまとめ: ${root}cluster.html`);
  console.log(`自前の POI: ${root}poi.html`);
  console.log("");
  console.log("Range の疎通確認:");
  console.log(`  pnpm tiles:check-range -- ${root}tiles/${region}.pmtiles`);
});
