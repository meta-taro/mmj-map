import { followState } from "./follow.js";
export type Track = import("./follow.js").Track;
export type Corner = import("./follow.js").Corner;
/**
 * 現在地の部品を組む。返す `control` を `map.addControl` に渡す。
 *
 * @param {{
 *   map: any, id: string, track: Track, corners: Corner[], color: string,
 *   onState: (detail: ReturnType<typeof followState> & { accuracy: number }) => void,
 * }} input
 */
export declare function createLocator({ map, id, track, corners, color, onState }: {
    map: any;
    id: string;
    track: Track;
    corners: Corner[];
    color: string;
    onState: (detail: ReturnType<typeof followState> & {
        accuracy: number;
    }) => void;
}): {
    control: {
        onAdd: () => HTMLDivElement;
        onRemove: () => void;
    };
    /** 外れるときの片付け。**位置の見張りを残さない**（残すと、頁を離れるまで測り続ける） */
    remove(): void;
};
