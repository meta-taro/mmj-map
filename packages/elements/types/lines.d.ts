/**
 * 線を色ごとに描く層（`<mmj-lines>` が使う）。**DOM を触らない。**
 *
 * バスの系統・配達の道順・散歩道など、**線の中身は使う側が GeoJSON で渡す**。
 * 色も線が持つ値を使い、**MMJ は色を作らない**（読めなければサイトのテーマカラー）。
 */
/**
 * 縁取り・線・押した線の帯の 3 枚。**この順で足す**（下から上）。
 *
 * @param {{ id: string, colorKey: string, fallback: string, width: number }} options
 */
export declare function buildLinesLayers({ id, colorKey, fallback, width }: {
    id: string;
    colorKey: string;
    fallback: string;
    width: number;
}): ({
    id: string;
    type: string;
    source: string;
    filter: (string | (string | string[])[])[];
    layout: {
        "line-cap": string;
        "line-join": string;
    };
    paint: {
        "line-color": string;
        "line-opacity": number;
        "line-width": number;
    };
} | {
    id: string;
    type: string;
    source: string;
    filter: (string | (string | string[])[])[];
    layout: {
        "line-cap": string;
        "line-join": string;
    };
    paint: {
        "line-color": (string | string[])[];
        "line-width": number;
        "line-opacity"?: undefined;
    };
} | {
    id: string;
    type: string;
    source: string;
    filter: (string | number | string[])[];
    layout: {
        "line-cap": string;
        "line-join": string;
    };
    paint: {
        "line-color": (string | string[])[];
        "line-width": number;
        "line-opacity": number;
    };
})[];
/**
 * 押した所で、**線より上に別の MMJ の部品（停留所の点・ピン）があるか。**
 * あれば押したのはそちらなので、線は吹き出しを出さない（**吹き出しが 2 つ重なる**のを防ぐ）。
 * ベース地図の層は数えない（線の下にあり、押す相手ではない）。
 *
 * @param {string[]} layerIds 押した所の層、**上から順**（`queryRenderedFeatures` の並び）
 * @param {string} id この線の層の名前
 */
export declare function isCoveredByOther(layerIds: string[], id: string): boolean;
