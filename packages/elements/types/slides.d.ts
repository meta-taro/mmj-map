/**
 * 地図を使ったスライド（`<mmj-slides>`）の判断。DOM は触らない。
 *
 * 1 枚ごとに「どこを・どの縮尺で・何年を」と見出しを持つ。送ると地図が動き、年が替わる。
 */
export type Slide = {
    center?: [number, number];
    zoom?: number;
    time?: string;
    heading: string;
};
/**
 * 1 枚の書き方を読む。**読めない場所・縮尺は捨てる**（推測した所へ飛ばない）。
 * 書いていない所は持たない——前の 1 枚のまま動かさない。
 *
 * @param {{ center?: string | null, zoom?: string | null, time?: string | null, heading?: string | null }} input
 * @returns {Slide}
 */
export declare function readSlide(input: {
    center?: string | null;
    zoom?: string | null;
    time?: string | null;
    heading?: string | null;
}): Slide;
/**
 * 次（1）か前（-1）の何枚目か。**端では止まる**（最後で押して頭へ戻ると、発表の途中で表紙が出る）。
 * @param {number} count @param {number} current @param {1 | -1} direction
 */
export declare function stepSlide(count: number, current: number, direction: 1 | -1): number;
/**
 * 押されたキーで何をするか。**使わないキーは奪わない**（Tab・文字）。
 * 発表用のリモコンは PageUp・PageDown を送る。
 *
 * @param {string} key
 * @returns {{ step: 1 | -1 } | { to: "first" | "last" } | null}
 */
export declare function keyAction(key: string): {
    step: 1 | -1;
} | {
    to: "first" | "last";
} | null;
/**
 * 指で払った向き。左へ払えば次（1）、右へ払えば前（-1）。
 * **短い動き・縦の動きは送らない**（説明文を読むためのスクロールと取り違えない）。
 *
 * @param {number} dx @param {number} dy @param {number} threshold
 * @returns {1 | -1 | 0}
 */
export declare function swipeDirection(dx: number, dy: number, threshold: number): 1 | -1 | 0;
/**
 * 地図をどう動かすか。場所も縮尺も無ければ動かさない。
 * **動きを減らす設定の人には飛ばさない**（その場で切り替える）。
 *
 * @param {Slide} slide @param {boolean} reduceMotion
 * @returns {{ center?: [number, number], zoom?: number, duration: number } | null}
 */
export declare function cameraFor(slide: Slide, reduceMotion: boolean): {
    center?: [number, number];
    zoom?: number;
    duration: number;
} | null;
/**
 * 札をどの角に置くか（`position` を書かなかったとき）。
 * - **広い地図は右上。**左は凡例（左上）と `<mmj-timeline>`（左下）が使い、左に縦へ積むと短い地図で重なる
 * - **狭い地図は左下。**右上に置くと、左上の凡例と横で重なる。左下なら操作盤と同じ列に積める
 *
 * @param {number} mapWidth 地図の入れ物の幅（**窓の幅ではない**。地図は頁の一部に小さく置かれる）
 * @returns {"top-right" | "bottom-left"}
 */
export declare function slidesCorner(mapWidth: number): "top-right" | "bottom-left";
/**
 * 説明文を段落に分ける（空行で区切る）。
 * **日本語の行の折り返しには空白を入れない。**HTML に書いた改行をそのまま空白にすると「でした。 次が」になる。
 * 英語の折り返しは空白 1 つ（語がくっつかないように）。
 *
 * @param {string} text
 * @returns {string[]}
 */
export declare function slideParagraphs(text: string): string[];
/**
 * 凡例を開いて始めるか。**低い地図では畳む**——凡例・時間の操作盤・札を全部広げると、
 * 携帯（地図の高さ 480px）で互いに重なり、凡例の最後の行が読めなかった。見出しを押せば開く。
 * @param {number} mapHeight 地図の入れ物の高さ
 */
export declare function legendStartsOpen(mapHeight: number): boolean;
/**
 * 札の幅。**右の操作の列にかからない幅**にする（狭い地図で、全画面の釦に札がかかった）。
 * @param {number} mapWidth 地図の入れ物の幅
 */
export declare function cardWidth(mapWidth: number): number;
