export type CardState = "closed" | "popup" | "sheet" | "panel" | "maximized";
/**
 * 狭い画面では、吹き出しではなく最大化から始める。
 *
 * **幅 360px に写真とタブは入らない。**吹き出しは地図の上に浮くので、
 * 画面が狭いほど「地図が見えない・中身も読めない」の両方が起きる。
 *
 * **数字は実測で決め直すこと。**いまは一般的な携帯の幅（375〜430）を
 * 全部含む値に置いている。
 */
export declare const NARROW_WIDTH = 480;
/**
 * 次の状態を決める。**知らない指示では状態を変えない。**
 *
 * @param {CardState} current
 * @param {"open" | "maximize" | "restore" | "close"} action
 * @param {CardState} [rest] 最大化から戻る先。狭い画面では "sheet"
 * @returns {CardState}
 */
export declare function nextCardState(current: CardState, action: "open" | "maximize" | "restore" | "close", rest?: CardState): CardState;
/**
 * その状態で出すボタン。
 *
 * **最大化中に「最大化」を出さない。**押しても何も起きないボタンを置くと、
 * 壊れているのか仕様なのか分からない。**送り先が無いときの「次へ」も同じ**。
 *
 * @param {CardState} state
 * @param {number} [siblings] その地図にある点の数。2 件以上で送りボタンが出る
 * @returns {("prev" | "next" | "maximize" | "restore" | "close")[]}
 */
export declare function controlsFor(state: CardState, siblings?: number): ("prev" | "next" | "maximize" | "restore" | "close")[];
/** ボタンに出す文字。**記号だけにしない**（読み上げにも押す人にも伝わらない） */
export declare const CONTROL_LABELS: {
    prev: string;
    next: string;
    maximize: string;
    restore: string;
    close: string;
};
/**
 * 隣の点へ送る。**端まで行ったら反対側へ回る。**
 *
 * 端でボタンを消すと**バーの並びがずれて、押す場所が動く**。
 * 端で無反応にすると、**壊れているのか端なのか区別がつかない**。
 *
 * @param {number} current いまの位置
 * @param {number} delta 次へなら 1、前へなら -1
 * @param {number} length 点の数
 * @returns {number}
 */
export declare function stepIndex(current: number, delta: number, length: number): number;
/**
 * id で点を引く。**無ければ -1。**
 *
 * **数で書き出す媒体がある**（`"shop_id": 7`）。URL から来る値は必ず文字列なので、
 * **文字に揃えてから比べる**。揃えないと「7 と "7" が別物」になり、
 * 共有された URL が**その店だけ開けない**という形で壊れる。
 *
 * @param {readonly any[]} features
 * @param {string | null | undefined} idKey
 * @param {string | null | undefined} id
 * @returns {number}
 */
export declare function indexOfShop(features: readonly any[], idKey: string | null | undefined, id: string | null | undefined): number;
/**
 * URL の query に、いま見ている点を書く。**新しい文字列を返す**（元は変えない）。
 *
 * **知らない値に触らない。**媒体は `?utm_source=...` のような値を付ける。
 * 丸ごと差し替えると、**その頁がどこから来たかを消してしまう**。
 * `&` で区切られた要素のうち `shop=` だけを入れ替える。
 *
 * @param {string} search いまの `location.search`
 * @param {string | null} id 書く id。`null` で外す
 * @returns {string} 新しい query（空なら空文字）
 */
export declare function writeShopParam(search: string, id: string | null): string;
/**
 * 見出しバーを付けるか。
 *
 * **短い吹き出しには付けない。**「大阪城」だけの箱にボタンを並べると、
 * 箱がボタンで埋まる。中身が増えたときだけ容れ物になる。
 *
 * @param {readonly unknown[]} parts `popup.js` が組んだ中身
 * @returns {boolean}
 */
export declare function needsChrome(parts: readonly unknown[]): boolean;
/**
 * `<mmj-marker>` の吹き出しに見出しバーを付けるか。**写真が載ったときだけ。**
 *
 * 会社の地図のピンは「名前・住所・リンク」の 3 行で、開いたまま置かれる。
 * 行数で決めると見出しバーが付き、**狭い画面では最大化から始まって地図が隠れる**。
 *
 * @param {readonly any[]} parts `popup.js` が組んだ中身
 */
export declare function markerNeedsChrome(parts: readonly any[]): boolean;
/**
 * 開いたときの最初の状態。
 *
 * **狭い画面では最大化から始める。**幅 360px の吹き出しに写真は入らない。
 * **見出しバーを持たない短い吹き出しは広げない**（広げても中身が無い）。
 *
 * @param {{ width: number, rich: boolean }} input
 * @returns {CardState}
 */
export declare function initialCardState(input: {
    width: number;
    rich: boolean;
}): CardState;
/**
 * 面に隠れていない、地図の見えている範囲。
 *
 * **面は地図の一部を覆う。**覆われた側へ点を送っても見えないので、
 * 「どこへ送れば見えるか」をここで出す（`panDelta` へ渡す）。
 *
 * 下から出る面なら上が、横から出る面なら反対側が残る。
 * **全面のときは残らない**ので `null`（送っても意味がない）。
 *
 * @param {{top:number,bottom:number,left:number,right:number} | null} map
 * @param {{top:number,bottom:number,left:number,right:number} | null} [pane]
 * @returns {{top:number,bottom:number,left:number,right:number} | null}
 */
export declare function visibleArea(map: {
    top: number;
    bottom: number;
    left: number;
    right: number;
} | null, pane?: {
    top: number;
    bottom: number;
    left: number;
    right: number;
} | null): {
    top: number;
    bottom: number;
    left: number;
    right: number;
} | null;
/**
 * キーの割り当て。**Escape は 1 段だけ戻す。**
 *
 * 最大化中の Escape でいきなり閉じると、**読んでいた店が消える**。
 * まず吹き出しへ戻し、もう一度で閉じる（ブラウザの全画面と同じ挙動）。
 *
 * @param {string} key
 * @param {CardState} state
 * @returns {"restore" | "close" | null} 何もしないなら null
 */
export declare function keyAction(key: string, state: CardState): "restore" | "close" | null;
export type Review = {
    text: string;
    rating: number | undefined;
    name: string | undefined;
    date: string | undefined;
    avatar?: string;
    photos?: string[];
};
/**
 * 口コミ本文を読む。**中身のあるものだけ返す。**
 *
 * 星と件数だけでは「4.3 がなぜ 4.3 なのか」が分からない
 * （2026-09-29・口コミが無い、という指摘）。
 *
 * **MMJ は要約しません。**書いた人の言葉のまま出します——
 * 要約した時点で、**書いた人が本当に困っていた所が落ちます**（baseline §27）。
 *
 * **媒体の書き出し方はまちまち**なので、次のどれでも受けます。
 *
 *     [{ text, rating?, name?, date?, avatar?, photos? }, ...]
 *     ["静かでよい", "珈琲が濃い"]
 *     "静かでよい\n珈琲が濃い"
 *
 * @param {Record<string, unknown>} properties
 * @param {string | null | undefined} key
 * `avatar`（書いた人の顔）と `photos`（その人が撮った写真）は**あるときだけ**付ける。
 * URL はカードの写真と同じ判定（`isSafeImage`）を通ったものだけ。
 *
 * @returns {Review[]}
 */
export declare function buildReviews(properties: Record<string, unknown>, key: string | null | undefined): Review[];
/**
 * 曜日ごとの営業時間を読む。
 *
 *     { "mon": ["10:00-18:00"], "wed": [], "sat": ["09:00-19:00"] }
 *     { "mon": ["11:00-14:00", "17:00-21:00"] }   // 昼と夜で分かれる店
 *
 * **書かれていない日と、空の日は同じ「休み」。**勝手に営業していることにしません。
 *
 * ## 「営業中」とは書きません
 *
 * **MMJ は判断しません。**いま開いているかどうかは、時差・祝日・臨時休業・
 * ラストオーダーを知らないと言えません。**知らないまま「営業中」と出すのは嘘**で、
 * その嘘は**閉まった店の前に人を立たせます**。
 *
 * 出すのは**書かれている時間そのもの**と、**今日がどの行か**までです。
 *
 * @param {unknown} value
 * @returns {{ key: string, label: string, spans: string[], closed: boolean }[]}
 */
export declare function parseHours(value: unknown): {
    key: string;
    label: string;
    spans: string[];
    closed: boolean;
}[];
/**
 * その日の曜日の鍵。**今日がどの行かを示すためだけ**に使います。
 *
 * @param {Date} date
 * @returns {string | null}
 */
export declare function todayKey(date: Date): string | null;
/**
 * つまんで動かした面を、指を離したところの高さで落ち着かせる。
 *
 * **横棒を出しておきながら動かなかった**（2026-09-29・下から出る面に見えるのに、
 * つまんでも動かない、という指摘）。
 * **触れそうに見えるのに触れないのは、横棒が無いより悪い。**
 *
 * **端は「戻る」側に寄せてある。**少し動かしただけで全面になったり
 * 閉じたりすると、**触るのが怖くなる**。
 *
 * @param {number} ratio 地図の高さに対する、面の高さの割合（0〜1）
 * @returns {"maximize" | "close" | "rest"}
 */
export declare function dropAction(ratio: number): "maximize" | "close" | "rest";
/**
 * `card-tabs` の指定を読む。**「見出し:属性名」の組**を並べたもの。
 *
 *     card-tabs="品書き:menu,クーポン:coupon"
 *
 * **渡すのは属性名で、値ではない**（`card-*` と同じ）。
 * **見出しだけは値**——媒体の属性名をそのまま画面に出すと `menu` と出てしまう。
 *
 * **壊れた指定で全部を捨てない。**書けている組だけ出す
 * （1 か所の書き間違いで、タブが丸ごと消えるほうが分かりにくい）。
 *
 * @param {string | null | undefined} attribute
 * @returns {{ label: string, key: string }[]}
 */
export declare function parseTabs(attribute: string | null | undefined): {
    label: string;
    key: string;
}[];
/**
 * `card-links` の指定を読む。**「見出し:属性名[:アイコンの URL]」の組。**
 *
 *     card-links="Instagram:ig_url:./icons/ig.svg,X:x_url"
 *
 * **MMJ はブランドのアイコンを配らない。**商標なので、こちらが持つと
 * **使う側が意図しない形で配る**ことになる。置く側が自分のものを渡す。
 * アイコンは省ける（省くと文字だけのリンクになる）。
 *
 * @param {string | null | undefined} attribute
 * @returns {{ label: string, key: string, icon: string | null }[]}
 */
export declare function parseLinks(attribute: string | null | undefined): {
    label: string;
    key: string;
    icon: string | null;
}[];
/**
 * リンクの中身を読む。**中身があって、安全なものだけ返す。**
 *
 * @param {Record<string, unknown>} properties
 * @param {readonly { label: string, key: string, icon: string | null }[]} spec
 * @param {(value: any) => boolean} isSafe URL を確かめる関数（`popup.js` の `isSafeLink`）
 * @returns {{ label: string, href: string, icon: string | null }[]}
 */
export declare function buildLinks(properties: Record<string, unknown>, spec: readonly {
    label: string;
    key: string;
    icon: string | null;
}[], isSafe?: (value: any) => boolean): {
    label: string;
    href: string;
    icon: string | null;
}[];
/**
 * タブの中身を読む。**中身のあるタブだけ返す。**
 *
 * 押しても何も出ないタブを並べると、**壊れているのか空なのか分からない**
 * （`controlsFor` と同じ理由）。店ごとにクーポンの有無が違うので、ここで効く。
 *
 * @param {Record<string, unknown>} properties
 * @param {readonly { label: string, key: string }[]} spec
 * @returns {{ label: string, text?: string, node?: HTMLElement, rich?: boolean }[]}
 */
export declare function buildTabs(properties: Record<string, unknown>, spec: readonly {
    label: string;
    key: string;
}[], rich?: Set<any>): {
    label: string;
    text?: string;
    node?: HTMLElement;
    rich?: boolean;
}[];
/**
 * `card-live` の指定を読む。**「見出し:URL の型」。**
 *
 *     card-live="いまの情報:./live/{id}.json"
 *
 * ## なぜ別扱いなのか
 *
 * クーポン・シフト・今日の品切れは**時間で変わる**。GeoJSON に書くと
 * **地図と一緒に持ち歩かれて古くなり**、オフラインで開いた人に
 * **先月のクーポンが今日の顔で出る**。
 *
 * ## 代わりに払うもの
 *
 * **「どの店を開いたか」が配信元に伝わる。**MMJ の部品はどこへも送らないが、
 * **取りに行く先は使う側のサーバー**なので、そこには残る。
 * **使うかどうかは置く側が決める**（既定では取りに行かない）。
 *
 * @param {string | null | undefined} attribute
 * @returns {{ label: string, template: string } | null}
 */
export declare function parseLive(attribute: string | null | undefined): {
    label: string;
    template: string;
} | null;
/**
 * 取りに行く URL を組む。**`{id}` が無い型は使わない。**
 *
 * `{id}` を書き忘れると、**全部の店で同じものを取りに行く**。
 * 画面には「何か出ている」ので、**間違いに気づけない**形になる。
 *
 * @param {string} template
 * @param {string | null | undefined} id
 * @returns {string | null}
 */
export declare function liveUrl(template: string, id: string | null | undefined): string | null;
/**
 * 取ってきたものから文字を読む。**中身が無ければ null**（空のタブを出さない）。
 *
 * 文字列そのままでも、`{"text": "..."}` でも受ける。
 * **形を 1 つに決めない**のは、置く側の既存の API に合わせられるようにするため。
 *
 * @param {unknown} json
 * @returns {string | null}
 */
export declare function readLiveText(json: unknown): string | null;
/**
 * カードの中身を「いつも見えるぶん」と「タブの中へ入れるぶん」に分ける。
 *
 * **題と写真は、タブを切り替えても出したまま。**どの店を見ているかが消えると、
 * **切り替えた先が何の店か分からなくなる**。
 *
 * 残すものの一覧は `ALWAYS_VISIBLE`（撮影者の表記もここに入る）。
 *
 * **元の配列は変えない**（ECC coding-style）。
 *
 * @param {readonly any[]} parts `popup.js` が組んだ中身
 * @returns {{ head: any[], rest: any[] }}
 */
export declare function splitForTabs(parts: readonly any[]): {
    head: any[];
    rest: any[];
};
/**
 * 指にいちばん近い点を選ぶ。**無ければ `null`。**
 *
 * **指は点より太い。**点は半径 5px（縁を入れて 13px）で、触る目標の目安
 * （Apple 44pt / Material 48dp）の 1/4 しかない。点が小さくて指で押しにくい、
 * という指摘（2026-09-29）。
 *
 * そこで**見えない当たり判定を広げる**が、広げると**隣と重なる**。
 * 重なった候補の先頭を取ると、**目で見て選んだ点と違うものが開く**ので、
 * **押した位置にいちばん近い点**を選ぶ。
 *
 * **点だけを見る。**線や面は中心が意味を持たないので飛ばす。
 *
 * @param {readonly any[]} features 重なって返ってきた候補
 * @param {{ x: number, y: number } | null} point 押された画面上の位置
 * @param {(coordinates: any) => { x: number, y: number }} project 座標を画面へ写す関数
 * @returns {any | null}
 */
export declare function nearestByPoint(features: readonly any[], point: {
    x: number;
    y: number;
} | null, project: (coordinates: any) => {
    x: number;
    y: number;
}): any | null;
/**
 * カードが地図の外へ出ているぶんを、`map.panBy` に渡す値にして返す。
 *
 * **吹き出しは地図の座標に貼り付いている。**端の点を押すと、そのぶん外へ出る。
 * **外へ出たカードは、押せないだけでは済まない。**実測（2026-09-28）では
 * 地図の上端 y=265 に対し吹き出しの上端が y=168 になり、
 * **頁のヘッダの下に潜って、カードのボタンを押したつもりが
 * メニューのリンクを押していた**（別の頁へ飛ぶので、見ていた店も地図も消える）。
 *
 * **地図を送る向きと、画面で物が動く向きは逆。**カードを下へ出したいときは、
 * 地図を上へ送る（`panBy([0, -n])`）。
 *
 * @param {{ top: number, bottom: number, left: number, right: number } | null} card
 * @param {{ top: number, bottom: number, left: number, right: number } | null} map
 * @param {number} [margin] 端に残す余白
 * @returns {[number, number]} `map.panBy` に渡す値
 */
export declare function panDelta(card: {
    top: number;
    bottom: number;
    left: number;
    right: number;
} | null, map: {
    top: number;
    bottom: number;
    left: number;
    right: number;
} | null, margin?: number): [number, number];
/**
 * GeoJSON の `properties` から、カードの中身へ割り当てる。
 *
 * **500 店を手書きしない。**`<mmj-poi label-key="shop_name">` と同じ発想で、
 * 「どの属性に何が入っているか」だけを受け取る。
 * **媒体ごとに名前が違う**（`name` / `title` / `shop_name`）ので、推測しない。
 *
 * ```html
 * <mmj-poi src="./shops.geojson"
 *          card-title="name" card-images="photos"
 *          card-image-credit="photo_author" card-image-credit-href="photo_author_url"
 *          card-rating="rating" card-rating-count="reviews"
 *          card-href="url" card-body="description"></mmj-poi>
 * ```
 *
 * **写真は配列でも、区切り文字でも受ける。**GeoJSON の属性に配列を入れられない
 * 書き出し方をする媒体があるため（実際に多い）。
 *
 * @param {Record<string, unknown>} properties
 * @param {Record<string, string | null>} keys `card-*` で指定された属性名
 * @returns {{
 *   title: unknown, images: unknown[], body: unknown,
 *   imageCredit: unknown, imageCreditHref: unknown,
 *   rating: number | undefined, ratingCount: number | undefined,
 *   href: unknown, hrefLabel: string | undefined,
 * }} `buildCardContent` へ渡す形
 */
export declare function mapCardFields(properties: Record<string, unknown>, keys: Record<string, string | null>): {
    title: unknown;
    images: unknown[];
    body: unknown;
    imageCredit: unknown;
    imageCreditHref: unknown;
    rating: number | undefined;
    ratingCount: number | undefined;
    href: unknown;
    hrefLabel: string | undefined;
};
/**
 * URL の `?shop=<id>` から、開く店を読む。
 *
 * **「この店いいよ」と送るのは頁の共有。**復元できないと、結局
 * 店舗ページへ飛ばすことになり、**地図で完結させた意味が消える**。
 *
 * ## なぜ `#` ではなく `?` なのか
 *
 * **`#` は地図が持ち主。**`<mmj-map hash>` を付けると MapLibre が
 * `#15/34.70/135.49` を書き込むが、**その実装は自分の形以外を捨てる**
 * （`getHashString()` が `#${zoom}/${lat}/${lng}` を丸ごと返す・5.24.0 と 6.12.0 で確認）。
 * `#shop=` に置くと、**地図を少し動かしただけで消える**。
 * 消えたことは画面に出ないので、**共有して初めて壊れているのが分かる**。
 *
 * @param {string} search `location.search`
 * @returns {string | null}
 */
export declare function readShopParam(search: string): string | null;
