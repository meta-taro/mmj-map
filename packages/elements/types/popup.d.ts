/**
 * 吹き出しの中身を組む。**ここは純粋関数**で、DOM は要素側が作る。
 *
 * **`setHTML` を使わない。**媒体が登録した文字列をそのまま HTML として実行すると、
 * `<img onerror=...>` の 1 行で、その地図を置いたページ全体が乗っ取られる。
 * この製品は「媒体側が POI を登録する」使い方を想定しているので、
 * **入ってくる文字列を信用しない**（baseline §21）。
 *
 * ここが返すのは**組み立ての指示**だけ。要素側が `createElement` と
 * `textContent` で組むので、文字が HTML として解釈される経路が存在しない。
 */
/**
 * 画像の URL として通してよいか。
 *
 * **通すのは http / https と相対パスだけ。**
 * `javascript:` は `src` に入れられると押した瞬間に走る。
 * `data:` は「画像に見せかけた SVG」からスクリプトが走る経路がある。
 * **迷ったら通さない**（通した結果は、置いた人のページで起きる）。
 *
 * **外にも出す。**吹き出しの `<img src>` だけでなく、ピンの中に写真を入れる
 * SVG の `<image href>` も同じ経路で危ない URL を踏む（`route.js` の `stepPinSpec`）。
 * **判定を写すと、片方だけ直す事故が起きる**ので、同じものを呼ぶ。
 * @param {string} value
 */
export declare function isSafeImage(value: string): boolean;
export type PopupPart = {
    kind: "image";
    src: string;
    alt: string;
} | {
    kind: "text";
    text: string;
};
/**
 * @typedef {{ kind: "image", src: string, alt: string } | { kind: "text", text: string }} PopupPart
 */
/**
 * 目印の吹き出し。写真・名前のあとに、**住所の行（`body`）とリンク（`href`）**を置ける。
 * 会社の地図で「名前・住所・ホームページ」を 1 行に詰めると、携帯ではみ出すため。
 *
 * @param {{
 *   text?: string | null, image?: string | null, imageAlt?: string | null,
 *   body?: string | null, href?: string | null, hrefLabel?: string | null,
 * }} input
 * @returns {any[]} **中身が無ければ空**（空の箱を開かないため）
 */
export declare function buildPopupContent(input: {
    text?: string | null;
    image?: string | null;
    imageAlt?: string | null;
    body?: string | null;
    href?: string | null;
    hrefLabel?: string | null;
}): any[];
/**
 * リンクとして通してよいか。
 *
 * **`javascript:` は押した瞬間に走る。**媒体が登録した文字列が `href` に入る
 * 作りなので、ここを通すと**その地図を置いたページが乗っ取られる**。
 * `data:` も同じ理由で通さない。
 *
 * **電話とメールは通す。**店の情報として普通に要るし、実行はされない。
 * @param {string | null | undefined} value
 */
export declare function isSafeLink(value: string | null | undefined): boolean;
/**
 * 星を、読める形にする。
 *
 * **星だけにしない。**読み上げには「★★★★☆」が伝わらない。
 * そして**件数が無い評価は根拠が無い**ので、あれば必ず添える。
 *
 * **読めない値は出さない。**`0 件の星`を出すと、評価が無いのに有るように見える。
 *
 * @param {unknown} value
 * @param {unknown} count
 * @returns {string | null}
 */
export declare function formatRating(value: unknown, count: unknown): string | null;
/**
 * カードの中身を組む。**ここも純粋関数**で、DOM は要素側が作る。
 *
 * 並びは**見る順**——題 → 写真 → 撮影者 → 星 → 長文 → リンク。
 *
 * **危ないものは落として、残りは出す。**写真 1 枚のせいでカード全部を
 * 消すと、**なぜ出ないのかが誰にも分からない**。
 *
 * ## 撮影者の表記（`credit`）は、写真の直下から離さない
 *
 * 写真の提供元が「**写真に添えて撮影者名を出すこと**」を条件にしていることがある。
 * これは体裁ではなく**使用条件**なので、長文に混ぜる（説明文と区別が付かない）、
 * タブへ入れる（**開かないと見えない**）では満たせない。
 *
 * **その地物に 1 つ。**`card-images` は複数枚を受けるが、撮影者を枚数へ
 * 推測で割り振ると、**別の写真に別人の名前が付く**という、いちばん避けたい
 * 壊れ方になる。**写真が 1 枚も出ていなければ、この行も出さない**（添える先が無い）。
 *
 * @param {{
 *   title?: unknown, images?: unknown, body?: unknown,
 *   imageCredit?: unknown, imageCreditHref?: unknown,
 *   rating?: unknown, ratingCount?: unknown,
 *   href?: unknown, hrefLabel?: unknown, bodyRich?: unknown,
 *   links?: { label: string, href: string, icon: string | null }[],
 * }} input
 * @returns {any[]} **中身が無ければ空**（空の箱を開かないため）
 */
export declare function buildCardContent(input: {
    title?: unknown;
    images?: unknown;
    body?: unknown;
    imageCredit?: unknown;
    imageCreditHref?: unknown;
    rating?: unknown;
    ratingCount?: unknown;
    href?: unknown;
    hrefLabel?: unknown;
    bodyRich?: unknown;
    links?: {
        label: string;
        href: string;
        icon: string | null;
    }[];
}): any[];
/**
 * 続いている写真を 1 つのまとまりにする。**ここも純粋関数。**
 *
 * **縦に積むと、星も長文もリンクも画面の外へ出る。**
 * 実測（2026-09-28）: 写真 2 枚で吹き出しが 422px になり、地図からはみ出して
 * **見出しバーがヘッダの下に潜った**。横に流せば、高さは写真 1 枚ぶんで済む。
 *
 * **1 枚のときはまとめない。**横スクロールの手がかりを出しても、流す先が無い。
 *
 * **離れた写真はまとめない。**間に文字が挟まっているのは、
 * 「ここまでが 1 組」という別の意図。並び順は変えない。
 *
 * @param {any[]} parts
 * @returns {any[]}
 */
export declare function groupParts(parts: any[]): any[];
