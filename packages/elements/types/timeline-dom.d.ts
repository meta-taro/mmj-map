/**
 * `<mmj-timeline>` の操作盤。今の年を大きく、その下に 前・再生・次・つまみ。
 * **判断は `timeline.js`（純粋関数）。**ここは並べて、押されたことを伝えるだけ。
 *
 * - **今の年は地図の中に大きく出す。**画面を撮って資料へ貼ると、頁の見出しは付いて来ない
 * - **キーボードで全部できる。**釦は Tab で届いて Enter・空白で押せる。つまみは矢印で動く
 * - **マウスでも 1 つずつ送れる。**つまみのほかに、前・次の釦を置く
 * - **押す目標は 36px 以上**
 */
/**
 * 操作盤を組む。返す `control` を `map.addControl` に渡す。
 *
 * @param {{
 *   frames: string[],
 *   format: (time: string) => string,
 *   onToggle: () => void, onStep: (direction: 1 | -1) => void, onSeek: (index: number) => void,
 * }} input
 */
export declare function createTimelinePanel({ frames, format, onToggle, onStep, onSeek }: {
    frames: string[];
    format: (time: string) => string;
    onToggle: () => void;
    onStep: (direction: 1 | -1) => void;
    onSeek: (index: number) => void;
}): {
    control: {
        onAdd: () => HTMLDivElement;
        onRemove: () => void;
    };
    /** 操作盤そのもの（`<mmj-slides>` が狭い地図で年の表示を引き受けるとき、隠す） */
    element: HTMLDivElement;
    /** @param {boolean} playing */
    setPlaying(playing: boolean): void;
    /** @param {string} time */
    setTime(time: string): void;
};
