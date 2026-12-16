export type LngLat = [number, number];
export type Track = {
    coords: LngLat[];
    times: number[];
    cum: number[];
};
/** 選べる再生の倍率（実際の時間の何倍で流すか）。**切りのよい数だけ**にして、画面で読みやすくする */
export declare const TRACK_SPEEDS: readonly number[];
/**
 * GeoJSON から読む。線があれば最初の線を、無ければ `time` の付いた点の集まりを読む。
 * @param {any} data
 * @returns {Track}
 */
export declare function trackFromGeoJson(data: any): Track;
/**
 * GPX から読む。`<trkpt lat lon>` と、その中の `<time>`。**時刻の無い点は落とす。**
 * DOMParser を使わないのは、試験と Node でも同じに動かすため（GPX で要るのはこの 3 つだけ）。
 * @param {string} text
 * @returns {Track}
 */
export declare function trackFromGpx(text: string): Track;
/**
 * 届いた文字から読む。`<` で始まれば GPX、ほかは GeoJSON。
 * @param {string} text
 * @returns {Track}
 */
export declare function readTrack(text: string): Track;
/**
 * その時刻に居た所。点と点のあいだは、時刻の割合で補う。始まりより前は始まり、終わりより後は終わり。
 * @param {Track} track @param {number} time
 * @returns {{ lngLat: LngLat, index: number, fraction: number }}
 */
export declare function positionAt(track: Track, time: number): {
    lngLat: LngLat;
    index: number;
    fraction: number;
};
/**
 * その時刻までに通った線。最後の点は、補った今の位置。
 * @param {Track} track @param {number} time
 * @returns {LngLat[]}
 */
export declare function trailTo(track: Track, time: number): LngLat[];
/**
 * その時刻の速さ（km/h）。前後 15 秒の**2 点のあいだの直線**で測る。終わったあとは 0。
 * 点をたどった道のりで測らないのは、GPS の揺れのぶん道のりが伸び、止まっていても歩いて見えるため
 * （見本のログで、時速 4.5km の散歩が 6.5km と出た）。
 * @param {Track} track @param {number} time
 */
export declare function speedAt(track: Track, time: number): number;
/**
 * ログの始まりと終わりの時刻（ms）、長さ（ms）、道のり（m）。
 * @param {Track} track
 */
export declare function trackSpan(track: Track): {
    start: number;
    end: number;
    duration: number;
    meters: number;
};
/**
 * 経った時間を「分:秒」に。1 時間を超えたら「時:分:秒」。
 * @param {number} ms
 */
export declare function formatClock(ms: number): string;
/**
 * 全体がおよそ 1 分で流れる倍率を、用意した倍率から選ぶ。
 * @param {number} durationMs ログの長さ
 */
export declare function autoSpeed(durationMs: number): number;
/**
 * 1 段速く（+1）・遅く（-1）。端では止まる。用意に無い倍率からは、近い側の段へ寄る。
 * @param {number} speed @param {1 | -1} step
 */
export declare function nextSpeed(speed: number, step: 1 | -1): number;
