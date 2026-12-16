import { createPlayer } from "./track-player-dom.js";
export type Track = import("./track.js").Track;
export declare class MmjTrack extends HTMLElement {
    #private;
    /** 再生する。終わりに居れば頭から */
    play(): void;
    /** 止める。**見えないところで回し続けない** */
    pause(): void;
    /**
     * 好きな時刻へ飛ぶ。
     * @param {number} elapsed 始まりから経った ms
     */
    seek(elapsed: number): undefined;
}
