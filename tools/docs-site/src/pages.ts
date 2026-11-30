/**
 * サイトに載せる文書。**ここに書いたものだけが頁になる。**
 *
 * 載せるのは「MMJ を使う人が読むもの」。作る側の記録（`docs/pdca.md`・`docs/test-specs/`・
 * `docs/feedback/`・`docs/origin/`）は載せない。GitHub では読めるので、消えるわけではない。
 *
 * 並びは、使う人が読む順（入れる → 置く → タイル → 配信 → 見た目 → 決めたこと）。
 */
export interface Page {
  /** リポジトリの根からの道 */
  readonly src: string;
  /** 出す頁の名前 */
  readonly out: string;
  /** 頁の題と、一覧に出す名前 */
  readonly title: string;
  /** 一覧と検索結果に出す 1 文 */
  readonly summary: string;
}

export const PAGES: readonly Page[] = Object.freeze([
  {
    src: "docs/install/ja.md",
    out: "install.html",
    title: "導入",
    summary: "npm から入れる・CDN から読む・自分の頁に地図を 1 枚置くまで。",
  },
  {
    src: "docs/elements/README.md",
    out: "elements.html",
    title: "部品の使い方",
    summary: "<mmj-map> と、その中に置く部品（目印・道案内・検索・一覧など）の属性とイベントの全部。",
  },
  {
    src: "docs/recipes/walking-route.md",
    out: "walking-route.html",
    title: "駅から歩く経路を作る",
    summary: "MMJ は経路を計算しない。線を手元で前もって作り、<mmj-route> に渡す手順。",
  },
  {
    src: "docs/tiles/README.md",
    out: "tiles.html",
    title: "ベースタイルを作る",
    summary: "公開データと公開ツールだけで、使う範囲のタイルを切り出す手順。",
  },
  {
    src: "docs/tiles/inspect.md",
    out: "tile-inspect.html",
    title: "タイルを開いて数える",
    summary: "「地名が出ない」をタイルの中身から切り分ける道具。",
  },
  {
    src: "docs/serving/README.md",
    out: "serving.html",
    title: "タイルを配信する",
    summary: "HTTP Range に応える場所へタイルを置く（Cloudflare R2 + Worker の例）。",
  },
  {
    src: "styles/README.md",
    out: "styles.html",
    title: "スタイル",
    summary: "6 枚の配色の決まりごと。目印・川の名前・路線色をどう出しているか。",
  },
  {
    src: "docs/styles/README.md",
    out: "style-check.html",
    title: "スタイルの検査",
    summary: "スタイルが実行時にだけ空になる壊れ方を、出す前に止める検査。",
  },
  {
    src: "docs/decisions.md",
    out: "decisions.html",
    title: "決めたこと",
    summary: "設計で決めたことと、その理由・採らなかった案・止めるべき条件。",
  },
]);
