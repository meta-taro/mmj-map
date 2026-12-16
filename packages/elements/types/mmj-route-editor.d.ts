import { buildPanel } from "./route-editor-dom.js";
export type EditRoute = import("./route-edit.js").EditRoute;
/** @typedef {import("./route-edit.js").EditRoute} EditRoute */
export declare class MmjRouteEditor extends HTMLElement {
    #private;
    /** 保存する GeoJSON（`<mmj-route>` が読む形） */
    get value(): {
        type: string;
        features: any[];
    };
    /** 外から経路を入れ直す（GeoJSON か、その文字）。「1 つ戻す」の履歴は消える */
    set value(input: {
        type: string;
        features: any[];
    });
    /** 1 つ戻す。戻せたら `true` */
    undo(): boolean;
    /** 線も案内も消す（名札の名前は残す）。戻せる */
    clear(): void;
}
