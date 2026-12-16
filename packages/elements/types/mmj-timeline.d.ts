import { createTimelinePanel } from "./timeline-dom.js";
export declare class MmjTimeline extends HTMLElement {
    #private;
    /**
     * 好きな時点へ飛ぶ。並びに無い時点は無視する。
     * @param {string} time
     */
    seek(time: string): void;
    /** 再生する。終わりに居れば頭から */
    play(): void;
    /**
     * 操作盤を隠す・戻す。**狭い地図で `<mmj-slides>` が年の表示を引き受ける**ときに使う
     * （札と操作盤と凡例で、携帯の地図がほとんど覆われた）。年を置き換える働きは止めない。
     * @param {boolean} hidden
     */
    setPanelHidden(hidden: boolean): void;
    /** 止める */
    pause(): void;
}
