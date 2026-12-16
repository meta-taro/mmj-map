/**
 * 導入者の色を、スタイルの役割へ当てる。**ここは純粋関数。**
 *
 * **こちらは色を 1 つも作らない**（baseline §11 / D-002）。
 * 受け取った色を、どのレイヤのどの paint に置くかを決めているだけ。
 * 1 色から土台の配色を機械的に作る（陸・水・道の明度を振る）のは
 * **D-002 が採らなかった案**なので、ここには入れていない。
 *
 * 想定している使い方は 2 つ。
 *
 *   <mmj-map accent="#0A5FFF">             サイトのテーマカラー 1 色
 *   <mmj-map palette-url="./brand.json">   26 の役割を全部指定する
 *
 * どちらも、土台になるスタイル（`style-url`）は導入者が選ぶ。
 */
/**
 * 役割 → そのスタイルのどこに当たるか。
 *
 * **MMJ が配る 6 枚のレイヤ id に合わせてある**（6 枚とも同じ構成であることは
 * `tools/style-check/test/parity.test.ts` が見ている）。
 * 自前のスタイルでも、この id を保っていればそのまま当たる。
 *
 * **当たらなかったことは `applyPalette` の `applied` で分かる。**
 * 黙って 0 件で通すと、色を渡したのに何も変わらない地図が出る。
 */
export declare const ROLE_LAYERS: {
    background: {
        layer: string;
        prop: string;
    }[];
    earth: {
        layer: string;
        prop: string;
    }[];
    landcover: {
        layer: string;
        prop: string;
    }[];
    green: {
        layer: string;
        prop: string;
    }[];
    built: {
        layer: string;
        prop: string;
    }[];
    paved: {
        layer: string;
        prop: string;
    }[];
    water: {
        layer: string;
        prop: string;
    }[];
    waterway: {
        layer: string;
        prop: string;
    }[];
    buildings: {
        layer: string;
        prop: string;
    }[];
    path: {
        layer: string;
        prop: string;
    }[];
    "road-minor": {
        layer: string;
        prop: string;
    }[];
    "road-medium": {
        layer: string;
        prop: string;
    }[];
    "road-major": {
        layer: string;
        prop: string;
    }[];
    "highway-casing": {
        layer: string;
        prop: string;
    }[];
    highway: {
        layer: string;
        prop: string;
    }[];
    rail: {
        layer: string;
        prop: string;
    }[];
    "rail-hatch": {
        layer: string;
        prop: string;
    }[];
    boundary: {
        layer: string;
        prop: string;
    }[];
    station: {
        layer: string;
        prop: string;
    }[];
    "station-fill": {
        layer: string;
        prop: string;
    }[];
    "label-city": {
        layer: string;
        prop: string;
    }[];
    "label-station": {
        layer: string;
        prop: string;
    }[];
    "label-neighbourhood": {
        layer: string;
        prop: string;
    }[];
    "label-water": {
        layer: string;
        prop: string;
    }[];
    "label-poi": {
        layer: string;
        prop: string;
    }[];
    halo: {
        layer: string;
        prop: string;
    }[];
};
/**
 * `accent` の 1 色が当たる役割。
 *
 * **地図全体をテーマカラーで塗らない。**塗ると地物の区別が付かなくなり、
 * 地図として読めなくなる。色を置くのは「そこが一番目に入る線」と
 * 「押せる点」に絞ってある。目印・まとまり・自前 POI の既定色も同じ色になる。
 *
 * **足りなければ `palette-url` で全部指定できる。**ここは便利のための既定であって、
 * 制限ではない。
 */
export declare const ACCENT_ROLES: string[];
/**
 * 役割ごとの色をスタイルへ当てる。**元のスタイルは書き換えない**（ECC coding-style）。
 *
 * @param {any} style 読み込んだスタイル
 * @param {Record<string, string>} colors 役割 → 色
 * @returns {{ style: any, applied: number }} `applied` は実際に当たった paint の数
 */
export declare function applyPalette(style: any, colors: Record<string, string>): {
    style: any;
    applied: number;
};
/**
 * その色の上に置いたとき、**黒い絵記号が消えるか**。
 *
 * 地図の操作ボタン（＋ − 方位）は、MapLibre が**黒で描いた画像**として持っている。
 * 暗い面へ置き換えると黒同士で見えなくなるので、反転させるかどうかをここで決める。
 *
 * **色を作ってはいない**（baseline §11）。反転は変換であって、新しい指し値ではない。
 *
 * **読めない値は「暗い」と決めつけない。**決めつけると、
 * 明るい地図で絵記号のほうが消える（壊れ方が反対になるだけで、同じく壊れている）。
 *
 * 平均ではなく**見えかたの重み**（sRGB の相対輝度）で測る。
 * 同じ `0x80` でも、緑は青よりずっと明るく見える。
 *
 * @param {string | null | undefined} color `#rgb` か `#rrggbb`
 * @returns {boolean}
 */
export declare function isDarkColor(color: string | null | undefined): boolean;
/**
 * 面（吹き出し・カード・一覧）の地色を決める。
 *
 * ## 何が起きていたか
 *
 * 面の地色は**スタイルのラベルの縁取り色**を借りていた。明るいスタイルでは
 * 白なので地図から浮くが、**暗いスタイルでは地図より暗い**。
 *
 * | スタイル | 地図の地色 | 縁取り（＝面の地色） | 対比 |
 * |---|---|---|---|
 * | modern-dark | `#1B1F24` | `#111418` | **1.12** |
 * | modern-neon | `#0E1020` | `#0B0D18` | **1.03** |
 * | modern-ink | `#FFFFFF` | `#FFFFFF` | **1.00** |
 *
 * 対比 1.1 は**枠としての形が見えない**。吹き出しが真っ黒で分かりにくい、
 * という指摘（2026-09-30）。
 *
 * ## 決めた規則
 *
 * **面は地図より暗くしない。**暗いと地図に沈むうえ、**影は暗い地の上では効かない**
 * （明るい地図で白い面＋影が読めるのは、影が見えるから）。
 *
 * 縁取り色が地図より明るければ、そのまま使う（明るいスタイルはこれまでどおり）。
 * 明るくなければ、**地図の地色を文字の側へ一定量だけ寄せる**。
 * **新しい指し値を作っていない**——スタイルが持つ 2 色の間を取るだけ（baseline §11）。
 *
 * @param {string | null | undefined} background 地図の地色
 * @param {string | null | undefined} text 文字色
 * @param {string | null | undefined} surface スタイルが持つ面の候補（ラベルの縁取り）
 * @returns {string | null} 使う地色。決められなければ null（呼ぶ側の既定に任せる）
 */
export declare function surfaceFor(background: string | null | undefined, text: string | null | undefined, surface: string | null | undefined): string | null;
/**
 * `accent` の 1 色を、役割ごとの色へ広げる。
 * @param {string} color
 * @returns {Record<string, string>}
 */
export declare function accentPalette(color: string): Record<string, string>;
/**
 * スタイルから、枠が借りる色を読む。
 *
 * **部品が色を持たないようにするために要る。**以前は暗いスタイルの値を
 * 部品側へ焼き込んでいたので、**明るいスタイルの上でポップアップだけ暗い箱**になっていた。
 *
 * 読めない値は `null`。**勝手に色を作らない**（baseline §11）。呼ぶ側が既定へ落とす。
 *
 * **テーマカラー（accent）はここに含めない。**含めると
 * 「導入者が渡した色」と「スタイルが元から持っている高速道路の色」が同じ名前になり、
 * **accent を渡していない地図の目印が灰色になる**（実際になった）。
 * 渡された色は `<mmj-map>` の `accent` プロパティが持つ。
 * @param {any} style
 */
export declare function readTheme(style: any): {
    background: string | null;
    surface: string | null;
    text: string | null;
    muted: string | null;
    border: string | null;
};
/**
 * スタイル自身が名乗っているテーマカラーを読む。
 *
 * `pnpm palette -- --style` が作ったスタイルは、**作った元の指し値を metadata に持つ**。
 * そこから読めば、`accent` 属性を書かなくても目印やまとまりが地図と揃う。
 *
 * **手書きの 6 枚にはこの欄が無いので null**。高速道路の色で代用しない
 * （代用すると、テーマカラーを渡していない地図の目印が灰色になる）。
 *
 * @param {any} style
 * @returns {string | null}
 */
export declare function readDeclaredAccent(style: any): string | null;
/**
 * 配色ごとの CSS クラス名。
 *
 * ポップアップの CSS は `<head>` に 1 枚入れる形なので、**名前が同じだと
 * 1 ページに配色違いの地図を並べたとき、最初の 1 枚の色が全部に効く**
 * （`themes.html` は 6 枚並ぶ）。色から名前を作って混ざらないようにする。
 *
 * **接頭辞を分けるのは、同じ色でも CSS が別だから。**吹き出しと地図の部品
 * （帰属表示・縮尺）は同じ 3 色を使うが、当てる先が違う。名前が同じだと
 * `<style>` は片方しか入らず、**後から来たほうが当たらない**。
 *
 * @param {{ background: string | null, text: string | null, border: string | null }} colors
 * @param {string} [prefix] 既定は `mmj-popup`（**既存の呼び出しの名前を変えないため**）
 * @returns {string}
 */
export declare function themeClassName(colors: {
    background: string | null;
    text: string | null;
    border: string | null;
}, prefix?: string): string;
