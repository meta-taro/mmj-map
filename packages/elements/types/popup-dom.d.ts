/**
 * 組み立ての指示から DOM を作る。
 * @param {{ kind: string, src?: string, alt?: string, text?: string, href?: string, label?: string }[]} parts
 * @returns {HTMLElement}
 */
export declare function renderPopup(parts: {
    kind: string;
    src?: string;
    alt?: string;
    text?: string;
    href?: string;
    label?: string;
}[]): HTMLElement;
/**
 * 口コミの並びを組む。**書いた人の言葉のまま出す**（要約しない・baseline §27）。
 *
 * **本文が主役。**星と名前は添えもので、無くても読める形にする。
 *
 * @param {{ text: string, rating?: number, name?: string, date?: string, avatar?: string, photos?: string[] }[]} reviews
 * @returns {HTMLElement}
 */
export declare function renderReviews(reviews: {
    text: string;
    rating?: number;
    name?: string;
    date?: string;
    avatar?: string;
    photos?: string[];
}[]): HTMLElement;
/**
 * 曜日ごとの営業時間の表。
 *
 * **「営業中」とは書かない。**いま開いているかは、時差・祝日・臨時休業・
 * ラストオーダーを知らないと言えない。**知らないまま出すのは嘘**で、
 * その嘘は**閉まった店の前に人を立たせる**。
 *
 * 出すのは**書かれている時間**と、**今日がどの行か**まで。
 *
 * @param {{ key: string, label: string, spans: string[], closed: boolean }[]} days
 * @param {string | null} today
 * @returns {HTMLElement}
 */
export declare function renderHours(days: {
    key: string;
    label: string;
    spans: string[];
    closed: boolean;
}[], today: string | null): HTMLElement;
/**
 * タブ付きのカードの中身を組む。
 *
 * **題と写真は上に残す**（`splitForTabs`）。タブを切り替えても、
 * どの店を見ているかが消えない。
 *
 * **パネルは消さずに隠す。**作り直すと、**そのタブで読んでいた位置が毎回戻る**。
 *
 * **タブが 1 枚のときは帯を出さない。**押し先が 1 つしかないタブは、
 * 押せると思わせるだけで何も起きない（`controlsFor` と同じ）。
 *
 * @param {{ parts: any[], tabs: { label: string, text?: string, node?: HTMLElement, rich?: boolean }[] }} input
 * @returns {HTMLElement}
 */
export declare function renderTabbed(input: {
    parts: any[];
    tabs: {
        label: string;
        text?: string;
        node?: HTMLElement;
        rich?: boolean;
    }[];
}): HTMLElement;
/**
 * その配色の CSS を `<head>` に 1 枚だけ入れ、使うクラス名を返す。
 *
 * **配色ごとに分ける。**1 枚を共有すると、配色違いの地図を並べたとき
 * 最初の 1 枚の色が全部へ効く（`themes.html` は 6 枚並ぶ）。
 *
 * @param {{ background: string, text: string, border: string }} colors
 * @returns {string}
 */
export declare function ensurePopupContrast(colors: {
    background: string;
    text: string;
    border: string;
}): string;
/**
 * カードの CSS を `<head>` へ入れる。**吹き出しの CSS とは別の `<style>`。**
 *
 * 分けるのは、**短い吹き出しにはカードの指定が要らない**ため。
 * 同じ配色なら 1 回だけ入る（`id` で見ている）。
 *
 * @param {{ background: string, text: string, border: string }} colors
 * @param {string} className 吹き出しと同じ配色のクラス名
 */
export declare function ensureCardContrast(colors: {
    background: string;
    text: string;
    border: string;
}, className: string): string;
/**
 * 親の地図が読んだ配色を借りる。読めないところだけ既定へ落とす。
 *
 * **部品が色を持たないようにするため**（baseline §11）。以前は暗いスタイルの値を
 * 焼き込んでいたので、明るいスタイルの上でポップアップだけ暗い箱になっていた。
 *
 * @param {Element | null} parent
 */
export declare function popupColorsFrom(parent: Element | null): {
    background: any;
    text: any;
    border: any;
};
/**
 * 停留所の時刻表。**掲示と同じ形**（左に時、右に分を並べる）。
 *
 * 表が 2 つ以上あれば（行き先・平日／土休日）、上の釦で切り替える。
 * **「次の便」は渡された時刻から数える**（`now` が無ければ出さない。曜日の判断はしない）。
 *
 * @param {import("./timetable.js").Timetable[]} tables
 * @param {{ hour: number, minute: number } | null} now
 * @param {(table: import("./timetable.js").Timetable, now: { hour: number, minute: number }) => { time: string, inMinutes: number }[]} next
 * @returns {HTMLElement}
 */
export declare function renderTimetable(tables: import("./timetable.js").Timetable[], now: {
    hour: number;
    minute: number;
} | null, next: (table: import("./timetable.js").Timetable, now: {
    hour: number;
    minute: number;
}) => {
    time: string;
    inMinutes: number;
}[]): HTMLElement;
