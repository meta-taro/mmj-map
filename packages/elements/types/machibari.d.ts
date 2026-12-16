/**
 * まち針の斜め刺しと、種別の割合の輪。**ここは純粋関数。**地図も DOM も触らない。
 *
 * ## なぜ丸をやめる選択肢を足したか
 *
 * 丸い点は**どこを指しているか分からず、密集すると重なって読めない**
 * （2026-11-06・導入先からの依頼）。まち針は**針の先だけが位置を指し**、
 * 玉は右上へずらして描くので、店が密集しても先端どうしは重ならない。
 *
 * ## 値の出どころ
 *
 * 寸法と角度は、人が作った試作（claude.ai「ピン試作：まち針の斜め刺し」2026-11-06）の
 * 値を**そのまま**写している。**ここで形を作り直さない。**
 * 色は採用側が渡す（§11・MMJ は種別の色を決めない）。針の灰色だけは試作の値。
 *
 * 描く関数は 2D の context を受け取るだけにしてある。canvas を作るのは要素側。
 */
/** 種別ごとの件数を入れる、まとまりの属性名。**利用者の属性と衝突しない名前にする** */
export declare const RING_KEY_PREFIX = "mmj_k";
/**
 * 試作の値。**単位は CSS px**（試作の SVG の 1 単位を 1px として写す）。
 *
 * 角度は真横から測る。`-60` は「真上から右へ 30°」。選んだ点は `-90`（真上）。
 */
export declare const MACHIBARI: {
    rest: {
        length: number;
        radius: number;
        angle: number;
    };
    picked: {
        length: number;
        radius: number;
        angle: number;
    };
    needleWidth: number;
    needleColor: string;
    ballStroke: number;
    shadow: {
        dx: number;
        dy: number;
        rx: number;
        ry: number;
        color: string;
    };
    shine: {
        offset: number;
        radius: number;
        color: string;
    };
    tip: {
        radius: number;
        color: string;
    };
};
/** 輪の寸法。半径は件数で伸びるが、**60 件で止める**（大きくなりすぎると地図を隠す） */
export declare const RING: {
    base: number;
    perCount: number;
    countCap: number;
    width: number;
    inset: number;
};
/**
 * まち針 1 本の寸法。**針先が画像のどこにあるか**を返す（そこを地図の点へ合わせる）。
 *
 * @param {boolean} picked
 * @returns {{ width: number, height: number, tip: { x: number, y: number },
 *   head: { x: number, y: number }, radius: number }}
 */
export declare function needleGeometry(picked: boolean): {
    width: number;
    height: number;
    tip: {
        x: number;
        y: number;
    };
    head: {
        x: number;
        y: number;
    };
    radius: number;
};
/**
 * `icon-offset`。**左上を基準に置き、針先のぶんだけ戻す**と、針先が座標に乗る。
 * @param {boolean} picked
 * @returns {[number, number]}
 */
export declare function needleOffset(picked: boolean): [number, number];
/**
 * 針先から見た玉の中心（px）。**押す目標は玉**なので、当たり判定をここへずらす。
 * @param {boolean} picked
 * @returns {[number, number]}
 */
export declare function ballOffset(picked: boolean): [number, number];
/**
 * 輪の半径。
 * @param {number} count
 */
export declare function ringRadius(count: number): number;
/**
 * 輪の弧。**12 時から時計回り**に、渡された順で並べる。
 * 対応に無い種別（と、種別を持たない点）は最後に既定の色でまとめる。
 * 0 件の種別は弧を作らない（**幅 0 の弧でも、端の丸みが点になって見える**）。
 *
 * @param {number} total
 * @param {readonly number[]} counts `colors` と同じ順
 * @param {readonly string[]} colors
 * @param {string} fallbackColor
 * @returns {{ color: string, start: number, end: number }[]}
 */
export declare function ringArcs(total: number, counts: readonly number[], colors: readonly string[], fallbackColor: string): {
    color: string;
    start: number;
    end: number;
}[];
/**
 * 種別ごとに数える `clusterProperties`。**数えるのは MapLibre**（D-011・自前で集計しない）。
 * @param {string} colorKey
 * @param {readonly { name: string }[]} colors
 * @returns {Record<string, any[]>}
 */
export declare function ringClusterProperties(colorKey: string, colors: readonly {
    name: string;
}[]): Record<string, any[]>;
/**
 * 輪の画像 id を作る式。**件数をそのまま id に入れる**ので、id から描き直せる。
 * @param {string} sourceId
 * @param {number} kinds 種別の数（`colors.length`）
 * @returns {any[]}
 */
export declare function ringImageExpression(sourceId: string, kinds: number): any[];
/**
 * 輪の id から件数へ戻す。**自分の source の輪だけ**を読む。
 * @param {string} sourceId
 * @param {unknown} id
 * @returns {{ total: number, counts: number[] } | null}
 */
export declare function ringImageParts(sourceId: string, id: unknown): {
    total: number;
    counts: number[];
} | null;
/**
 * まち針の画像 id を作る式。**色は値ごと**（対応に無ければ既定の色）。
 * @param {{ sourceId: string, picked: boolean, colorKey?: string | null,
 *   colors?: readonly { name: string, color: string }[], fallbackColor: string }} input
 * @returns {any[]}
 */
export declare function needleImageExpression(input: {
    sourceId: string;
    picked: boolean;
    colorKey?: string | null;
    colors?: readonly {
        name: string;
        color: string;
    }[];
    fallbackColor: string;
}): any[];
/**
 * まち針の id から色と状態へ戻す。
 * @param {string} sourceId
 * @param {unknown} id
 * @returns {{ color: string, picked: boolean } | null}
 */
export declare function needleImageParts(sourceId: string, id: unknown): {
    color: string;
    picked: boolean;
} | null;
/**
 * まち針を描く。**順番は影 → 針 → 玉 → 光 → 針先の白い点**（後に描いたものが上）。
 * @param {any} context CanvasRenderingContext2D（倍率は呼ぶ側で掛けておく）
 * @param {{ color: string, casing: string, picked: boolean }} input
 */
export declare function drawNeedle(context: any, input: {
    color: string;
    casing: string;
    picked: boolean;
}): void;
/**
 * 輪 1 つの箱の一辺（px）。
 * @param {number} total
 */
export declare function ringSize(total: number): number;
/**
 * 輪を描く。**件数の文字は描かない**（地図の文字層が受け持つ。フォントをスタイルと揃えるため）。
 * @param {any} context CanvasRenderingContext2D
 * @param {{ total: number, counts: readonly number[], colors: readonly string[],
 *   fallbackColor: string, fill: string }} input
 */
export declare function drawRing(context: any, input: {
    total: number;
    counts: readonly number[];
    colors: readonly string[];
    fallbackColor: string;
    fill: string;
}): void;
