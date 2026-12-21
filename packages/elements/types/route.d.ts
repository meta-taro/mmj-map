/**
 * 渡されなかったときの値。
 *
 * **色は新しく作っていない**（baseline §11）。`color` は MapLibre の Marker が元から
 * 使っている値で、`casingColor` は `styles/modern-dark.json` の `label-*` の縁取りと同じ。
 * **置く側が属性で差し替えられる**し、`<mmj-map accent>` があればそちらが既定になる。
 */
export declare const ROUTE_DEFAULTS: {
    color: string;
    casingColor: string;
    width: number;
    /** 縁取りは本体より何 px 太いか。**細いと縁にならない** */
    casingExtra: number;
    /** 案内文を読む属性名。媒体ごとに違うので差し替えられる */
    stepKey: string;
};
/**
 * 丸の下に付ける尖りの高さ（px）。**先端がその地点になる。**
 *
 * **丸だけだと、どこを指しているのか分からない。**地図の目印は
 * 「先端がその地点」という読み方が共通していて、丸を中央に置くと
 * **半径のぶん、指す場所がぼやける**（2026-10-09 の依頼）。
 *
 * **形は 3 回直している。**全部、実物を見ての指摘（同日）。
 *
 * 1. 8px は小さすぎた——「**さんかくがちいさくて視認できません**」
 * 2. 高さ 15px にしたら鋭くなった——「もうすこし緩和してほしい」
 * 3. 底辺を広げて比を 0.85（ほぼ正三角形）にしても変わらなかった——
 *    「**ちょと鋭利すぎてこわいのでかわいらしいピンがいいのです**」
 *
 * **3 で、比を直す路線そのものが誤りだと分かった。**
 * 原因は比ではなく、**丸と三角を別々に置いていたこと**。
 * 継ぎ目があるので「丸に針が刺さっている」ように見え、
 * 三角をどう整えても消えない。
 *
 * **一体の雫形にする。**本体の丸がそのまま下へ流れて先になる形
 * （地図のピンで一般的な形）。角が立たず、先も短い。
 *
 * **寸法と `d` は `pin.js` が持つ。**お店の点（canvas）でも同じ形を使うので、
 * **ここに数字を書き戻さないこと**（片方だけ直すと形が食い違う）。
 */
/**
 * ピンの中に何を出すかを決める。**ここは判断だけ**で、SVG は `mmj-route.js` が組む。
 *
 * ## なぜ要るのか
 *
 * **写真があることは、押す前に分からないといけない。**
 * 2026-10-09 に「**ピンに画像があるとわからないですよ**」と指摘を受けた。
 * 吹き出しを開くまで分からないなら、**写真は無いのと同じ**になる
 * （`3d-route.html` を独立させたときの「押さないと出ない機能は、無いのと同じ」と同型）。
 *
 * **合図のために別の印を足さない。**丸の中が写真になっていれば、
 * **小さくて何が写っているか分からなくても「写真がある」は伝わる**
 * （「ちいさくてみえなくてもよくて、そうするとなんかがぞうあるなってわかる感じ」）。
 * 輪や角マークを足すのは、同じことを二重に言うことになる。
 *
 * **安全でない URL は写真として扱わない。**SVG の `<image href>` は
 * 吹き出しの `<img src>` と同じ経路で危ない URL を踏むので、
 * **`popup.js` と同じ判定**を通す（写すと片方だけ直す事故が起きる）。
 *
 * ## 線の上で溶けないようにする
 *
 * **色だけで描くと、経路の線と同化する。**2026-10-09 に
 * 「みちあんないの線といろがどうかしています。**ボーダーでほそいせんでかこめるといいかも**」
 * と指摘を受けた。線は「色 ＋ 縁取り（casing）」で地図から浮かせているので、
 * **ピンも同じ作りにする**。**新しい色は作らない**（baseline §11）——
 * 線の縁取りと同じ値（`casingColor`）で細く囲う。
 *
 * @param {{ image?: unknown }} step `extractSteps` が返す 1 件
 * @param {string} color 丸と縁の色（`step-color` / `accent` / 既定）
 * @param {string} [casing] 囲いの色。既定は経路の線の縁取りと同じ
 * @returns {{
 *   kind: "photo" | "dot", href: string | null,
 *   radius: number, body: number, tail: number,
 *   width: number, height: number, color: string, casing: string,
 * }}
 */
export declare function stepPinSpec(step: {
    image?: unknown;
}, color: string, casing?: string): {
    kind: "photo" | "dot";
    href: string | null;
    radius: number;
    body: number;
    tail: number;
    width: number;
    height: number;
    color: string;
    casing: string;
};
/**
 * 経路の source と layer を組む。
 *
 * - `offset`：線を進む向きの右へずらす幅（px・負で左）。`route-marks.js` の `sideOffset` が決める
 * - `arrowImage`：線の上に並べる矢印の画像の名前。**渡したときだけ**矢印の層を足す
 *   （画像は呼ぶ側が `addImage` する。画素の大きさが画面の密度で変わるため）
 *
 * @param {{ id: string, data: any, color?: string, casingColor?: string, width?: number, offset?: number, arrowImage?: string }} input
 * @returns {{ sourceId: string, source: any, layers: any[] }}
 */
export declare function buildRouteSpec(input: {
    id: string;
    data: any;
    color?: string;
    casingColor?: string;
    width?: number;
    offset?: number;
    arrowImage?: string;
}): {
    sourceId: string;
    source: any;
    layers: any[];
};
/**
 * 案内文を持つ点を拾う。**壊れたデータでも落ちない**（空を返す）。
 *
 * @param {any} data GeoJSON
 * @param {string} [key] 案内文を読む属性名
 * @returns {{ lngLat: [number, number], text: string, image: string | null }[]}
 */
export declare function extractSteps(data: any, key?: string): {
    lngLat: [number, number];
    text: string;
    image: string | null;
}[];
/**
 * 寄せるときの左右の余白（px）。**名札がはみ出す側に、はみ出すぶんだけ**空ける。
 *
 * 名札は地点の真上に左右へ広がる。0.14.0 は「線の余白 + 長いほうの名札の半分」を**左右の両側に**
 * 空けていて、狭い画面で 1 段ほど引いて見えた（導入先の報告・2026-11-25）。直したのは 2 つ。
 *
 * - **名札が要るのは縁との隙間（`edge`）だけ。**線の余白（`base`）に名札の幅を足さない
 * - **名札が線の内側に収まる側は空けない**
 *
 * 余白を増やすと線の幅が縮み、地点どうしが近づく。**縮んだ幅で測り直す**（数回で落ち着く）。
 * 高さで寄せ方が決まるときは線の幅がもっと狭く、名札の余裕は増えるので、ここで足りる。
 *
 * @param {{
 *   width: number,
 *   base: number,
 *   edge: number,
 *   west: number,
 *   east: number,
 *   tags: readonly { lng: number, half: number }[],
 * }} input `width` は地図の幅、`base` は線の余白、`edge` は名札と縁の隙間、`half` は名札の幅の半分
 * @returns {{ left: number, right: number }}
 */
export declare function fitSides({ width, base, edge, west, east, tags }: {
    width: number;
    base: number;
    edge: number;
    west: number;
    east: number;
    tags: readonly {
        lng: number;
        half: number;
    }[];
}): {
    left: number;
    right: number;
};
/**
 * 名札（出発・到着）が、案内のピンに隠れない置き方。**返すのは、ずらす量だけ**（px）。
 *
 * 名札はピンより奥に置いている（写真のピンを隠さないため）。そのため、地点のそばにピンがあると
 * **ピンが名札の字を隠した**（390px で「見本の■場所」・導入先の報告・2026-11-25）。
 *
 * 1. **横へずらす。**近いほうへ。ただし尖り（地点を指す所）が名札の中に残る範囲で、
 *    地図の縁から `edge` 以上離れたまま、ほかのピンにも重ならないこと
 * 2. それができなければ、**地点の下へ返す**（尖りは上を向く）。ピンは地点の上に立つので、
 *    下はたいてい空いている。持ち上げると上の隅の部品（「徒歩 12 分」など）に潜った（手元で撮って見つけた）
 * 3. 下も塞がっていれば（写真のピンが下にある・地図の下の縁を越える）、**ピンの上まで持ち上げる**
 *    （尖りは細い線で地点まで伸ばす）
 *
 * 避けるものには、ピンのほか地図の隅の部品（拡大の釦・帰属表示）も入れてよい。
 *
 * @param {{
 *   tag: { left: number, top: number, right: number, bottom: number },
 *   pins: readonly { left: number, top: number, right: number, bottom: number }[],
 *   width: number,
 *   height: number,
 *   edge: number,
 *   gap: number,
 *   tailInset: number,
 *   tail: number,
 * }} input `tag` はずらす前の名札の箱、`pins` は避けるものの箱（どちらも地図の左上からの px）。
 *   `width` `height` は地図の大きさ、`gap` はピンとの隙間、`tailInset` は尖りと名札の端との最小の距離、
 *   `tail` は名札の下端から尖りの先（地点）までの高さ
 * @returns {{ dx: number, stem: number, below: boolean }} `dx` は右へずらす量、`below` は地点の下へ返すか、
 *   `stem` は尖りを伸ばす長さ（上なら持ち上げた量、下へ返したなら、さらに沈めた量）
 */
export declare function dodgeTag({ tag, pins, width, height, edge, gap, tailInset, tail }: {
    tag: {
        left: number;
        top: number;
        right: number;
        bottom: number;
    };
    pins: readonly {
        left: number;
        top: number;
        right: number;
        bottom: number;
    }[];
    width: number;
    height: number;
    edge: number;
    gap: number;
    tailInset: number;
    tail: number;
}): {
    dx: number;
    stem: number;
    below: boolean;
};
/**
 * 経路ぜんぶが収まる範囲。**座標が無ければ `null`。**
 * `[0,0]` へ寄せない（アフリカ沖の海へ飛ばされると、間違いだと気づきにくい）。
 *
 * @param {any} data GeoJSON
 * @returns {[[number, number], [number, number]] | null} `[[西,南],[東,北]]`
 */
export declare function routeBounds(data: any): [[number, number], [number, number]] | null;
