/**
 * 操作盤を組む。返す `control` を `map.addControl` に渡す。
 *
 * @param {{
 *   duration: number, speed: number,
 *   onToggle: () => void, onSeek: (elapsed: number) => void, onSpeed: (step: 1 | -1) => void,
 * }} input
 */
export declare function createPlayer({ duration, speed, onToggle, onSeek, onSpeed }: {
    duration: number;
    speed: number;
    onToggle: () => void;
    onSeek: (elapsed: number) => void;
    onSpeed: (step: 1 | -1) => void;
}): {
    control: {
        onAdd: () => HTMLDivElement;
        onRemove: () => void;
    };
    /** @param {boolean} playing */
    setPlaying(playing: boolean): void;
    /** @param {number} elapsed @param {number} kmh */
    setTime(elapsed: number, kmh: number): void;
    /** @param {number} value */
    setSpeed(value: number): void;
};
