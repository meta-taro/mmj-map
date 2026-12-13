/**
 * 線を色ごとに描く層（`<mmj-lines>` が使う）。**DOM を触らない。**
 *
 * バスの系統・配達の道順・散歩道など、**線の中身は使う側が GeoJSON で渡す**。
 * 色も線が持つ値を使い、**MMJ は色を作らない**（読めなければサイトのテーマカラー）。
 */

/** 線だけを描く（同じファイルに点や面があっても、線として描かない） */
const ONLY_LINES = ["in", ["geometry-type"], ["literal", ["LineString", "MultiLineString"]]];

/**
 * 縁取り・線・押した線の帯の 3 枚。**この順で足す**（下から上）。
 *
 * @param {{ id: string, colorKey: string, fallback: string, width: number }} options
 */
export function buildLinesLayers({ id, colorKey, fallback, width }) {
  // `to-color` は読めた最初の値を使う。**読めない色でも層が落ちない**
  const color = ["to-color", ["get", colorKey], fallback];
  const round = { "line-cap": "round", "line-join": "round" };
  return [
    {
      id: `${id}-casing`,
      type: "line",
      source: id,
      filter: ONLY_LINES,
      layout: round,
      paint: { "line-color": "#000000", "line-opacity": 0.45, "line-width": width + 3 },
    },
    { id, type: "line", source: id, filter: ONLY_LINES, layout: round, paint: { "line-color": color, "line-width": width } },
    {
      id: `${id}-focus`,
      type: "line",
      source: id,
      // **最初は何も選ばない。**押した線の id に差し替える
      filter: ["==", ["id"], -1],
      layout: round,
      paint: { "line-color": color, "line-width": width * 2.5, "line-opacity": 0.45 },
    },
  ];
}
