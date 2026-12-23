/**
 * 施設の中の道順を、立体の図（zumen が描く）の上で選ぶ。**DOM に触らない純粋関数だけ。**
 *
 * ## 分け方
 * - **土台の図と道の網は zumen が描く。**図は SVG（明暗 2 枚・同じ形）、網は JSON。
 *   網の座標は**図の viewBox の単位そのもの**（立体の投影は zumen 側で済ませてある）
 * - **道を選んで線を引くのは MMJ。**お店がいくつあっても、図と網は施設に 1 つで済む
 *
 * MMJ は館内のデータを持たない（地図と同じく、見せ方だけを持つ）。網を渡すのは導入する側。
 *
 * ## 網の形（version 1）
 *
 *     { "version": 1, "weight": "euclidean", "viewBox": [0, 0, 1200, 800],
 *       "image":  { "light": "plan.svg", "dark": "plan-dark.svg" },   ← 土台の図（網の置き場所から見た場所）
 *       "points": [{ "id", "name", "kind", "facility"?, "x", "y", "lng"?, "lat"? }],
 *       "ways":   [{ "from", "to", "kind", "say"?, "badge"?: { "x", "y" } }],   ← badge は番号の置き場所
 *       "routes": [...] }   ← zumen が先に選んだ答え。ここでは読まない（試験の答え合わせ用）
 *
 * `kind` は点が entrance / shop / elevator / stairs / escalator / turn、
 * 道が walk / stairs / escalator / elevator。**道は向きのある 1 本ずつ**（上りのエスカレーターを下らない）。
 */
export type FloorPoint = {
    id: string;
    name: string;
    kind: string;
    facility: string;
    x: number;
    y: number;
    lng: number | null;
    lat: number | null;
};
export type FloorWay = {
    from: string;
    to: string;
    kind: string;
    say: string;
    badge: {
        x: number;
        y: number;
    } | null;
};
export type FloorImage = {
    light: string;
    dark: string;
};
export type Floor = {
    viewBox: [number, number, number, number];
    image: FloorImage | null;
    points: FloorPoint[];
    ways: FloorWay[];
};
export type FloorStep = {
    number: number;
    text: string;
    arrive: string;
    x: number;
    y: number;
    way: {
        from: string;
        to: string;
    };
};
/**
 * zumen の網を読む。**読めないもの（版違い・viewBox 無し）は null。**
 * 壊れた点と、無い点を指す道は捨てて、残りを読む（1 か所の書き間違いで全部を捨てない）。
 *
 * @param {unknown} json
 * @returns {Floor | null}
 */
export declare function readFloor(json: unknown): Floor | null;
/** 行き先にこれを渡すと、**いちばん近い非常口（`kind: "exit"`）**へ向かう */
export declare const NEAREST_EXIT = "@exit";
/**
 * 入口からお店までの道を選ぶ。**図の上の長さがいちばん短い道**（ダイクストラ）。
 * 道は向きのとおりにしかたどらない。着けなければ null。
 *
 * 行き先が `NEAREST_EXIT` なら、非常口のうち、いちばん近いものまでの道を選ぶ。
 *
 * @param {Floor} floor
 * @param {string} from
 * @param {string} to 点の `id`、または `NEAREST_EXIT`
 * @param {{ stepFree?: boolean }} [options] `stepFree` で階段とエスカレーターを通らない
 * @returns {FloorPoint[] | null}
 */
export declare function findFloorPath(floor: Floor, from: string, to: string, options?: {
    stepFree?: boolean;
}): FloorPoint[] | null;
/**
 * 道順の手順。**`say` の付いた道の始まりの点に、1 から順に番号を振る。**
 * 番号の札を置く場所と、並べる文が同じ順になる（図の ①② と文の 1. 2. が食い違わない）。
 *
 * 同じ 2 点を階段とエレベーターの両方が結ぶ施設もあるので、**道を選んだときと同じ `stepFree` を渡す。**
 *
 * **上下の道（階段・エスカレーター・エレベーター）の手順には、着く所の名前を `arrive` に添える。**
 * 同じ道が、途中の階で降りる経路にも通り過ぎる経路にも使われるので、文（`say`）には降りる階を書けない。
 * そこで、同じ種類の上下の道が続いた最後の点の名前を使う（次の手順の始まりで区切る）。
 * 着く所が行き先そのものなら添えない（行き先の名前は見出しに出ている）。
 *
 * @param {Floor} floor
 * @param {FloorPoint[]} path
 * @param {{ stepFree?: boolean }} [options]
 * @returns {FloorStep[]}
 */
export declare function floorSteps(floor: Floor, path: FloorPoint[], options?: {
    stepFree?: boolean;
}): FloorStep[];
