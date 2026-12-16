/** 案内の欄の大きさが変わったときに、欄（form）から出す出来事の名前 */
export declare const RESIZE_EVENT = "mmj-re-resize";
export declare function ensureEditorStyle(): void;
/**
 * 操作の帯。**キーボードだけでも線を引ける**ように「真ん中に置く」を持つ
 * （地図を矢印キーで送り、真ん中に点を置く）。
 *
 * @param {{
 *   onMode: (mode: "line" | "step") => void,
 *   onCenter: () => void,
 *   onUndo: () => void,
 *   onClear: () => void,
 * }} handlers
 */
export declare function buildPanel(handlers: {
    onMode: (mode: "line" | "step") => void;
    onCenter: () => void;
    onUndo: () => void;
    onClear: () => void;
}): {
    element: HTMLDivElement;
    /** @param {"line" | "step"} mode */
    setMode(mode: "line" | "step"): void;
    /**
     * @param {string} summary
     * @param {string[]} messages
     * @param {{ canUndo: boolean, empty: boolean }} state
     */
    setStatus(summary: string, messages: string[], state: {
        canUndo: boolean;
        empty: boolean;
    }): void;
};
/**
 * 線の点。**見た目は小さく、押せる所は 32px**（指で掴めるように）。
 * 出発と到着は大きくして「出」「着」を入れる——どちらから引いたかが見て分かる。
 *
 * @param {"start" | "end" | "middle"} role
 * @param {string} label 読み上げ用
 */
export declare function vertexElement(role: "start" | "end" | "middle", label: string): HTMLDivElement;
/**
 * 線の点を押したときの小窓（消すだけ）。
 * @param {() => void} onRemove
 */
export declare function vertexMenu(onRemove: () => void): HTMLButtonElement;
/**
 * 案内の点の入力欄。**打っている間は保存しない**——欄を離れたとき（`change`）に 1 回だけ渡す。
 * 打つたびに渡すと、「1 つ戻す」が 1 字ずつ戻ることになる。
 *
 * **撮った向きと看板の幅は、写真の下にたたんで置く。**写真を置いた人だけが開けばよく、
 * ひとことだけの案内では邪魔になる。今は地図に出ないが、カメラをかざす案内で写真を
 * 位置合わせの起点にするときに要る（撮った日に書いておかないと、現地で測り直しになる）。
 *
 * @param {{ instruction: string, image: string, bearing?: string, targetWidth?: string }} step
 * @param {{
 *   onChange: (change: { instruction?: string, image?: string, bearing?: string, targetWidth?: string }) => void,
 *   onRemove: () => void,
 * }} handlers
 */
export declare function stepForm(step: {
    instruction: string;
    image: string;
    bearing?: string;
    targetWidth?: string;
}, handlers: {
    onChange: (change: {
        instruction?: string;
        image?: string;
        bearing?: string;
        targetWidth?: string;
    }) => void;
    onRemove: () => void;
}): {
    form: HTMLFormElement;
    focus: () => void;
};
