/**
 * 写真を入れるピンの寸法（px）。
 *
 * `radius` が写真の丸、`body` が本体の丸で、**差がそのまま輪**になる。
 * `tail` は本体の下端から先までの長さで、**丸の半径より短い**（長いと針に見える）。
 */
export declare const PIN_PHOTO: {
    radius: number;
    body: number;
    tail: number;
    width: number;
    height: number;
};
/**
 * 雫形の `d` を組む。**本体の丸が、そのまま下へ流れて先になる。**
 *
 * 肩は三次ベジェでなだらかに繋ぐ。**直線で繋ぐと角が立ち、鋭く見える。**
 *
 * @param {{ body: number, width: number, height: number }} size
 * @returns {string} SVG の `d`（`Path2D` にもそのまま渡せる）
 */
export declare function pinPath(size: {
    body: number;
    width: number;
    height: number;
}): string;
/**
 * 画像の id を作る。**色と URL をそのまま入れる**ので、id から読み戻せる。
 *
 * **色を入れないと使い回される。**MapLibre は id で画像を持つので、
 * 色を入れないと**同じ写真を使う 2 店が、先に描かれたほうの色で両方描かれる**。
 *
 * @param {string} sourceId
 * @param {string} color
 * @param {string} url
 */
export declare function pinImageId(sourceId: string, color: string, url: string): string;
/**
 * `名前:色` の対応を読む。**色は導入側が指定する**（§11・MMJ は色を作らない）。
 *
 * **色として読めないものは捨てる。**canvas は読めない色を黙って透明にするので、
 * 通すと**ピンが消えた理由が分からない**。16 進だけを受ける。
 *
 * @param {string | null | undefined} attribute `ramen:#E4572E,cafe:#C9A227`
 * @returns {{ name: string, color: string }[]}
 */
export declare function parsePinColors(attribute: string | null | undefined): {
    name: string;
    color: string;
}[];
/**
 * 画像の id から URL へ戻す。**自分の source のピンだけ**を読む。
 *
 * MapLibre は**描こうとしたときだけ** `styleimagemissing` で id を聞いてくる。
 * そのとき「何を読めばいいか」を知る唯一の手がかりがこの id なので、
 * **往復できることが要る**。
 *
 * @param {string} sourceId
 * @param {unknown} id
 * @returns {{ color: string, url: string } | null} ピンの id でなければ `null`
 */
export declare function pinImageParts(sourceId: string, id: unknown): {
    color: string;
    url: string;
} | null;
/**
 * 複数枚から**先頭の 1 枚**を取り出す。配列でも、`,` と改行で区切った文字列でも受ける
 * （`card-images` と同じ形をそのまま渡せるようにするため）。
 *
 * **安全でない URL は返さない。**canvas へ読み込む前に弾く
 * （判定は吹き出しの写真と同じ `isSafeImage`）。
 *
 * **危ないものが混ざっていたら、その値ごと捨てる。**`data:` は中に `,` を含むので
 * （`data:image/svg+xml,<svg …>`）、**割ってから 1 つずつ見ると、後半が
 * 「相対パス」に見えて通ってしまう**（実装したその場で試験に落ちた）。
 * 拾い直す利点より、取りこぼす危険のほうが重い。
 *
 * @param {unknown} value
 * @returns {string | null}
 */
export declare function firstImageUrl(value: unknown): string | null;
/**
 * `icon-image` に渡す式。**地物ごとに別の id** を作る。
 *
 * **先に全部登録しない。**この式が指す id のうち、MapLibre が実際に描こうとした
 * ぶんだけ `styleimagemissing` で聞いてくる。**画面の外も、ズームで間引かれた点も
 * 問い合わせが来ない**ので、1,027 件あっても作るのは画面に出ている数十枚だけ。
 *
 * **値が無い地物は空の id**にして、描こうとさせない（いままでの丸が残る）。
 * 複数枚のときは `,` までを切る（**残りは要素側が `firstImageUrl` で詰める**）。
 *
 * @param {{
 *   sourceId: string, fallbackColor: string,
 *   photoKey?: string | null, iconKey?: string | null,
 *   icons?: readonly { name: string, url: string }[],
 *   colorKey?: string | null, colors?: readonly { name: string, color: string }[],
 * }} input
 * @returns {any[]}
 */
export declare function pinImageExpression(input: {
    sourceId: string;
    fallbackColor: string;
    photoKey?: string | null;
    iconKey?: string | null;
    icons?: readonly {
        name: string;
        url: string;
    }[];
    colorKey?: string | null;
    colors?: readonly {
        name: string;
        color: string;
    }[];
}): any[];
