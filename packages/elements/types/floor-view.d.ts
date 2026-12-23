/**
 * `<mmj-floor>` の見せ方の決めごと。**DOM に触らない純粋関数だけ。**
 *
 * 道を選ぶのは `floor-route.js`、ここは選んだ道をどう見せるか（線・矢印・選択肢・広げ方）。
 */
/** 広げられる上限（元の大きさの何倍まで）。施設の図は、6 倍で売り場の字まで読める */
export declare const MAX_SCALE = 6;
export type Floor = import("./floor-route.js").Floor;
export type FloorPoint = import("./floor-route.js").FloorPoint;
export type XY = {
    x: number;
    y: number;
};
export type View = {
    scale: number;
    x: number;
    y: number;
};
export type Box = {
    width: number;
    height: number;
};
/**
 * @typedef {import("./floor-route.js").Floor} Floor
 * @typedef {import("./floor-route.js").FloorPoint} FloorPoint
 * @typedef {{ x: number, y: number }} XY
 * @typedef {{ scale: number, x: number, y: number }} View 図の映し方（左上をどれだけずらし、何倍にするか）
 * @typedef {{ width: number, height: number }} Box
 */
/**
 * 出発と行き先の選択肢。**出発は入口、行き先はお店（お手洗を含む）。**
 * 網に非常口（`kind: "exit"`）があれば、行き先の先頭に「近い非常口」を置き、出発にお店も並べる。
 * 曲がり角・エレベーター・階段は通り道で、選ぶ先ではない。並びは網に書かれた順（施設が決めた順）。
 *
 * @param {Floor} floor
 * @returns {{ starts: FloorPoint[], goals: FloorPoint[] }}
 */
export declare function floorChoices(floor: Floor): {
    starts: FloorPoint[];
    goals: FloorPoint[];
};
/**
 * 非常口への道を出すあいだ、必ず添える文。
 * **MMJ は、火や煙で通れなくなった道を知らない。**施設の放送と係員の案内が先に立つ。
 */
export declare const EXIT_NOTICE = "\u975E\u5E38\u306E\u3068\u304D\u306F\u3001\u65BD\u8A2D\u306E\u653E\u9001\u3068\u4FC2\u54E1\u306E\u6307\u793A\u306B\u5F93\u3063\u3066\u304F\u3060\u3055\u3044\u3002";
/**
 * 探す欄を出す選択肢の数。**これより多いときだけ出す**（少なければ箱を開けば全部見える）。
 * 大きな駅は出口・改札・店で数百になり、箱を開いて目で探すのは無理になる。
 */
export declare const SEARCH_FROM = 12;
/**
 * 箱に並べる選択肢。**名前の一部で絞る。**名前の無い点は id で見せ、id で探す。
 *
 * いま選んでいるものが絞った中に無ければ、先頭に件数の行（`heading`）を置く。
 * そうしないと、絞って 1 件だけ残ったとき、箱がそれを選んだ形で出て、**選び直しても「変わった」にならない。**
 *
 * @param {readonly FloorPoint[]} points
 * @param {string} query
 * @param {string} chosen
 * @returns {{ heading: string | null, options: { value: string, label: string }[] }}
 */
export declare function choiceList(points: readonly FloorPoint[], query: string, chosen: string): {
    heading: string | null;
    options: {
        value: string;
        label: string;
    }[];
};
/**
 * 線の座標（SVG の `points`）。図の単位なので、小数は 1 桁で足りる。
 *
 * @param {readonly XY[]} path
 */
export declare function routeLine(path: readonly XY[]): string;
/**
 * 進む向きの矢印。**区間の真ん中に、進む向きの角度（度・右が 0・下向きが 90）で置く。**
 * 矢印の大きさの {@link ARROW_GAP} 倍より短い区間には置かない。
 *
 * @param {readonly XY[]} path
 * @param {number} size 矢印の大きさ（図の単位）
 * @returns {{ x: number, y: number, angle: number }[]}
 */
export declare function routeArrows(path: readonly XY[], size: number): {
    x: number;
    y: number;
    angle: number;
}[];
/**
 * 土台の図の URL。**網に書かれた名前は、網の置き場所から見た相対**として解く。
 * 網に名前が無ければ null（置く側が `image` 属性で渡す）。
 *
 * @param {Floor} floor
 * @param {string} source 網の URL（解いたもの）
 * @param {boolean} dark 暗い版を使うか
 * @returns {string | null}
 */
export declare function floorImageUrl(floor: Floor, source: string, dark: boolean): string | null;
/**
 * どこからどこまでの道順か。図の読み上げ（`aria-label`）と見出しに同じ文を使う。
 *
 * @param {string} from
 * @param {string} to
 * @param {boolean} stepFree
 */
export declare function routeTitle(from: string, to: string, stepFree: boolean): string;
/**
 * 図を広げる・縮める。**押した点（枠の中の座標）を動かさない。**
 * 元の大きさより小さくはせず、{@link MAX_SCALE} 倍で止める。
 *
 * @param {View} view
 * @param {number} factor 今の何倍にするか
 * @param {XY} at 枠の左上からの位置（px）
 * @param {Box} box 枠の大きさ（px）
 * @returns {View}
 */
export declare function zoomAt(view: View, factor: number, at: XY, box: Box): View;
/**
 * 図を動かす（指・マウスで引いた分）。
 *
 * @param {View} view
 * @param {number} dx
 * @param {number} dy
 * @param {Box} box
 * @returns {View}
 */
export declare function panBy(view: View, dx: number, dy: number, box: Box): View;
/** 狭い枠で、はじめに道へ寄せるときの倍率の上限。**これ以上は、どの階のどこかが分からなくなる** */
export declare const FIT_SCALE = 2.5;
/**
 * 道が枠に収まるように寄せた映し方。**道の真ん中を枠の真ん中へ置き、{@link FIT_SCALE} 倍までで止める。**
 * 狭い枠（携帯）では、元の大きさだと施設全体が小さく、道が点のように見えるため。
 *
 * @param {readonly XY[]} path
 * @param {Box} box 枠の大きさ（px）
 * @param {[number, number, number, number]} viewBox
 * @returns {View}
 */
export declare function fitRoute(path: readonly XY[], box: Box, viewBox: [number, number, number, number]): View;
/**
 * 番号の札を、**どの 2 つも `gap` 以上離れるように**置き直す。座標と `gap` は同じ単位（図の単位）。
 * 縮めた図（携帯で上下に長い道を全部見せるとき）では、図の上で離れた札も画面では重なるため。
 *
 * 先の番号から順に置き、重なる札だけを元の場所のまわりへずらす（重なった相手から離れる向きを先に試す）。
 * 離れている札は動かさない。渡した並びは書き換えず、新しい並びを返す。
 *
 * @template {XY} T
 * @param {readonly T[]} spots
 * @param {number} gap
 * @returns {T[]}
 */
export declare function spreadBadges<T extends XY>(spots: readonly T[], gap: number): T[];
