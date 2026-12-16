/**
 * 受け口を足す。**外す手を返す。**
 *
 * **新しい API（`setMissingStyleImageResolver`）があればそちらを使う。**
 * MapLibre が結果を待ってくれるので、**「画像がありません」の警告が出ない**
 * （`styleimagemissing` だと、作り終わる前に 1 件ずつ警告が出る——実測で
 * `shops.html` に 3 件出た）。古い版では従来の催促で動かす。
 *
 * @param {any} map
 * @param {(id: unknown) => Promise<boolean>} handler 引き受けたら `true`
 * @returns {() => void}
 */
export declare function addImageResolver(map: any, handler: (id: unknown) => Promise<boolean>): () => void;
