/**
 * 面を値で塗り分ける（浸水深・地盤・震度・土砂災害の区域）。**ここは純粋関数。**
 *
 * ## 色はこちらで作らない
 *
 * ハザードマップの配色は、**国や自治体が決めた意味のある色**です
 * （浸水深の青、土砂災害の黄と赤）。**独自配色に置き換えると誤読を生みます**
 * ——`CLAUDE.md`「外界が色を決めているものは、配色ルールの適用外」。
 *
 * だから `steps` は**置く側が渡すもの**で、MMJ は並べ替えて描くだけです。
 *
 * ## MMJ は判断しない
 *
 * **「ここは危ない」とも「逃げろ」とも言いません。**渡された値を、
 * 渡された色で塗るところまでです（PRD §3 /
 * `docs/elements/README.md` の「防災・避難で使うときの約束」）。
 */
/** 既定値。**色は持たない**（置く側が渡す）ので、ここにあるのは濃さだけ */
export declare const FILL_DEFAULTS: {
    /**
     * 透かし具合。**下の地図が読めなくなると、避難に使えない。**
     * 道と建物が透けて見える濃さに置いている。**実測で詰め直すこと。**
     */
    opacity: number;
};
/**
 * 名札の札（区域の色の角丸に、濃い字）。
 *
 * **地図の地名は明るい灰の字**なので、名札を同じ字で出すと「大阪市 300円」が
 * 「豊中市」と同じ重さに見える。**札の色は区域の塗りと同じ式**で付ける（絵は 1 枚・SDF で色を後から付ける）。
 */
export declare const FILL_BADGE: {
    imageId: string;
    /** 濃い字。**塗りの色は置く側が選ぶ**ので、明るい色にも暗めの色にも読める濃さにする */
    textColor: string;
    textSize: number;
    /** 字のまわりの余白（px・上 右 下 左） */
    padding: number[];
    imageOptions: {
        sdf: boolean;
        pixelRatio: number;
        stretchX: number[][];
        stretchY: number[][];
        content: number[];
    };
};
/**
 * 札の絵（角丸の四角）。**SDF**（縁までの距離で濃さを決める）なので、色は `icon-color` で後から付く。
 * MapLibre の SDF は濃さ 192 前後を縁として描く。
 * @returns {{ width: number, height: number, data: Uint8Array }}
 */
export declare function badgeImage(): {
    width: number;
    height: number;
    data: Uint8Array;
};
/**
 * `steps` の指定を読む。**「しきい値:色」の組。**
 *
 *     steps="0.5:#cfe8ff,1:#8ec6ff,3:#3b82f6,5:#1e3a8a"
 *
 * **小さい順に並べ直す。**MapLibre の `step` は昇順でないと落ちる。
 * **壊れた組は飛ばす**（1 か所の書き間違いで、面が丸ごと消えるほうが分かりにくい）。
 *
 * @param {string | null | undefined} attribute
 * @returns {{ at: number, color: string }[]}
 */
export declare function parseSteps(attribute: string | null | undefined): {
    at: number;
    color: string;
}[];
/**
 * 面の source / layer を組む。
 *
 * **ベース地図には触らない**（D-001・データを持たない）。別 source を重ねるだけ。
 *
 * ## 名前の付いた範囲（`color`・`blur`・`labelKey`）
 *
 * 「守谷市」「つくば駅周辺」のような範囲は、値で塗り分けない。**色を 1 つ**渡す
 * （`steps` と `valueKey` の代わり）。`blur`（m）で縁から外へ薄くし、
 * `labelKey` の属性を名札にする。**ぼかしと名札には形そのものが要る**ので、
 * `src` に URL ではなく GeoJSON を渡す（要素の側で取ってから渡す）。仕組みは `fill-blur.js`。
 *
 * @param {{
 *   id: string,
 *   src: string | object,
 *   valueKey?: string,
 *   steps?: readonly { at: number, color: string }[],
 *   exact?: boolean,
 *   outline?: string,
 *   color?: string,
 *   opacity?: number,
 *   attribution?: string,
 *   blur?: number,
 *   labelKey?: string,
 * }} input
 * @returns {{ sourceId: string, source: any, layers: any[], raster?: any, images?: { id: string, image: { width: number, height: number, data: Uint8Array }, options: any }[] }}
 */
export declare function buildFillSpec(input: {
    id: string;
    src: string | object;
    valueKey?: string;
    steps?: readonly {
        at: number;
        color: string;
    }[];
    exact?: boolean;
    outline?: string;
    color?: string;
    opacity?: number;
    attribution?: string;
    blur?: number;
    labelKey?: string;
}): {
    sourceId: string;
    source: any;
    layers: any[];
    raster?: any;
    images?: {
        id: string;
        image: {
            width: number;
            height: number;
            data: Uint8Array;
        };
        options: any;
    }[];
};
/**
 * 塗りの色。**`color` が 1 つ**なら範囲の色、無ければ `steps` で値を塗り分ける。
 * @param {{ color?: string, valueKey?: string, steps?: readonly { at: number, color: string }[], exact?: boolean }} input
 * @returns {unknown}
 */
export declare function fillColor(input: {
    color?: string;
    valueKey?: string;
    steps?: readonly {
        at: number;
        color: string;
    }[];
    exact?: boolean;
}): unknown;
/**
 * 凡例に出す項目。**色だけ出しても、濃い青が何メートルかは誰にも分からない。**
 *
 * 区間で読ませ、**最後は「以上」**にする
 * （上限を書くと、そこで終わると読めてしまう）。
 *
 * **`exact` なら値そのものを並べる。**配達料を「1000 〜 3000」と出すと、
 * その間の金額があるように読めてしまう。`unit` は数の後ろにそのまま付け、桁は区切る。
 *
 * @param {readonly { at: number, color: string }[]} steps **昇順であること**
 * @param {{ exact?: boolean, unit?: string }} [options]
 * @returns {{ label: string, color: string }[]}
 */
export declare function legendItems(steps: readonly {
    at: number;
    color: string;
}[], options?: {
    exact?: boolean;
    unit?: string;
}): {
    label: string;
    color: string;
}[];
