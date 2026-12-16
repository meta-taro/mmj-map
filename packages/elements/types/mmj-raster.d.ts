export declare class MmjRaster extends HTMLElement {
    #private;
    /**
     * 時刻を送る。**見せ方だけを切り替える**（source は置いたまま）。
     * @param {number} index
     */
    showFrame(index: number): void;
    /** 送りを止める。**見えない紙芝居を回し続けない** */
    pause(): void;
    /** 送りを始める。既定は 700ms——速すぎると読めず、遅すぎると動いて見えない */
    play(): void;
}
