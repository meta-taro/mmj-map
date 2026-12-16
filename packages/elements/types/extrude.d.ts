/**
 * 建物を押し出して 3D にする。**ここは純粋関数**（DOM も MapLibre も触らない）。
 *
 * **データを足していない。**いま配っているタイルの `height` / `min_height` を
 * そのまま読む。実測（梅田 z16・pitch 60）では、3D にしても転送量は
 * **17 リクエスト / 735,015 バイトで 2D と 1 バイトも変わらなかった**。
 * 変わるのは描き方だけで、配信も取得も同じ。
 *
 * **色を決めていない。**押し出す面の色は、手書きスタイルの 2D 建物レイヤが
 * 持っている `fill-color` をそのまま読む。ここで新しい色を作ると、
 * 人が決めていない配色が既成事実になる（baseline §11 / D-002）。
 *
 * **陰影は MapLibre の既定のまま。**面ごとの明暗を自分で決めていない。
 * DESIGN.md に 3D の陰影の規定が無いため、**仮置き**として既定に委ねている
 * （D-011 でクラスタの色を仮置きにしたのと同じ扱い）。
 */
export declare const EXTRUSION_ID = "buildings-3d";
/**
 * 建物を立てるとき、地図をどこまで動かすか。
 *
 * **立てたのに何も起きないように見えるのを防ぐ。**押し出しは
 * **寄って（z14 未満では 1 棟も出ない）・傾けて**初めて見える。
 * どちらも足りない状態で入れると、**押しても画面が変わらず、壊れて見える**。
 *
 * 実測（2026-09-29・`route.html` 携帯幅）: 経路に合わせた寄りは z14.8 で、
 * **傾き 0 のままでも 86 棟は描かれていた**が、真上から見ているので平らにしか見えない。
 * 45 度へ倒すと 114 棟、60 度で 163 棟。**寄りより傾きのほうが効く。**
 *
 * **下げない。**すでに寄っている／傾けている人から、その値を奪わない。
 *
 * @param {{ zoom: number, pitch: number } | null | undefined} camera いまの地図
 * @returns {{ zoom?: number, pitch?: number } | null} 動かす必要が無ければ `null`
 */
export declare function extrusionCamera(camera: {
    zoom: number;
    pitch: number;
} | null | undefined): {
    zoom?: number;
    pitch?: number;
} | null;
/**
 * **走っている地図へ後から足すとき**、どのレイヤの前へ差し込むか。
 *
 * `addExtrusion` はスタイルを読み込む前に 1 回だけ使うもので、
 * **建物を歩きながら立てたり寝かせたりはできなかった**。
 * 知らない街では「その角のビルの形」が効くが、**ずっと立っていると
 * 上から道をたどるのが読みにくい**ので、切り替えられるほうがいい。
 *
 * 置き場所は `addExtrusion` と同じ「2D の建物のすぐ上」。
 * **後から足された経路や目印より下へ入る**ので、案内の線は建物に隠れない。
 *
 * @param {readonly string[] | null | undefined} layerIds いまの地図のレイヤ id（並び順のまま）
 * @returns {string | undefined} この id の前へ入れる。`undefined` は「いちばん上へ」
 */
export declare function extrusionBeforeId(layerIds: readonly string[] | null | undefined): string | undefined;
/**
 * 2D の建物レイヤから、押し出しレイヤを作る。
 *
 * **高さを持つものだけを押し出す。**持たないものに既定値を入れると、
 * データに無い高さをあるように見せることになる。実測では 3 割ほどが
 * `height` を持たず、そこは 2D のまま平らに残る。
 *
 * @param {Record<string, any>} buildingsLayer 手書きスタイルの 2D 建物レイヤ
 * @returns {Record<string, any>}
 */
export declare function buildExtrusionLayer(buildingsLayer: Record<string, any>): Record<string, any>;
/**
 * スタイルに押し出しレイヤを足した、新しいスタイルを返す。
 *
 * **元のスタイルは書き換えない。**手書きの正本をメモリ上でも壊さないため。
 * 2D の建物レイヤは残す（高さを持たない建物が消えないように）。
 *
 * @param {Record<string, any>} style
 * @returns {Record<string, any>}
 */
export declare function addExtrusion(style: Record<string, any>): Record<string, any>;
