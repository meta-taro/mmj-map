export declare class MmjMarker extends HTMLElement {
    #private;
    /**
     * **元の位置へ戻す口。**戻したことも `mmj-marker-move` で知らせる（`detail.reset` が `true`）。
     * @returns {boolean} 戻せたら `true`（動かせるピンでなければ `false`）
     */
    reset(): boolean;
}
