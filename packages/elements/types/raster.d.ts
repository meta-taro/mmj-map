/**
 * 重ねるラスタ（画像タイル）の組み立て。**ここは純粋関数。**DOM も地図も触らない。
 *
 * **1 つで広く効く。**雨雲レーダー・ハザードマップ・地盤・震度・空中写真は、
 * どれもラスタタイルで配られている。**面を塗る部品を作るより先に、これが要る。**
 *
 * **データは MMJ が持たない**（D-001）。導入者が出どころを指し、出典を名乗る。
 * `<mmj-poi>` と同じ線。
 *
 * ## 気をつけること
 *
 * **ラベルの上に重ねない。**重ねた瞬間、地名も駅名も読めなくなる。
 * 既定では**いちばん手前のラベルの下**へ入れる（`firstSymbolLayerId`）。
 *
 * **不透明のまま重ねない。**下の地図が見えないと、**その色がどこの話なのか**が読めない。
 * 浸水想定でも雨雲でも、**現在地と道が透けて見えて初めて使える**。
 */
/** 重ねるものの既定。**下の地図が透けないと、どこの話か読めない** */
export declare const RASTER_DEFAULTS: {
    opacity: number;
    tileSize: number;
};
/**
 * タイルの URL の形として通してよいか。
 *
 * **`{z}` `{x}` `{y}` が揃っていること。**揃っていないと MapLibre は
 * **同じ 1 枚を延々と貼り続ける**——地図は出るので、見ても間違いだと分からない。
 *
 * スキームは http / https と相対パスだけ（`popup.js` の画像と同じ理由）。
 * @param {string} value
 */
export declare function isTileTemplate(value: string): boolean;
/**
 * 時刻の見出しを並べる（`frames="09:00,10:00,…"`）。
 *
 * **見出しは人が書く。**「10:00」なのか「10 分後」なのか「10/7 10 時」なのかは、
 * 置く側しか知らない。番号から作ると、必ずどこかで嘘になる。
 *
 * @param {string | null | undefined} value
 * @returns {string[]}
 */
export declare function parseFrames(value: string | null | undefined): string[];
/**
 * `{t}` を時刻の番号で差し替える。
 *
 * `{t}` が無ければ触らない。**時刻で変わらないものを、変わるふりにしない。**
 *
 * @param {string} src
 * @param {number} index
 */
export declare function frameSrc(src: string, index: number): string;
/**
 * 時刻ぶんの source と layer を作る。
 *
 * **全部まとめて置いて、見せ方だけ切り替える。**時刻を変えるたびに source を
 * 作り直すと、切り替えのたびに取りに行って**白く抜ける**。置いておけば、
 * 2 周目からは控えが効いて、紙芝居のように進む。
 *
 * @param {{id: string, src: string, frames: readonly string[], opacity?: number,
 *          tileSize?: number, minZoom?: number, maxZoom?: number, attribution?: string}} input
 */
export declare function buildFrameSpecs(input: {
    id: string;
    src: string;
    frames: readonly string[];
    opacity?: number;
    tileSize?: number;
    minZoom?: number;
    maxZoom?: number;
    attribution?: string;
}): {
    sourceId: string;
    source: any;
    layer: any;
}[];
/**
 * いちばん手前のラベル（symbol レイヤ）の id。無ければ null。
 *
 * **重ねたものをこの下へ入れる。**上へ置くと地名が消える。
 * @param {any} style 読み込み済みのスタイル（`map.getStyle()`）
 * @returns {string | null}
 */
export declare function firstSymbolLayerId(style: any): string | null;
/**
 * source と layer を組む。
 *
 * @param {{
 *   id: string,
 *   src: string,
 *   opacity?: number,
 *   tileSize?: number,
 *   minZoom?: number,
 *   maxZoom?: number,
 *   attribution?: string,
 * }} input
 * @returns {{ sourceId: string, source: any, layer: any }}
 */
export declare function buildRasterSpec(input: {
    id: string;
    src: string;
    opacity?: number;
    tileSize?: number;
    minZoom?: number;
    maxZoom?: number;
    attribution?: string;
}): {
    sourceId: string;
    source: any;
    layer: any;
};
