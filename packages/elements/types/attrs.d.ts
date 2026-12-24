/**
 * "経度,緯度" を読む。**GeoJSON と同じ並び**（lng, lat）。
 * 読めなければ null を返す。**勝手に [0,0] へ置かない**
 * （アフリカ沖の海に置かれた地図は、間違いだと気づきにくい）。
 * @param {string | null | undefined} value
 * @returns {[number, number] | null}
 */
export declare function parseLngLat(value: string | null | undefined): [number, number] | null;
/**
 * zoom を読む。読めなければ既定値。MapLibre の範囲（0〜24）へ収める。
 * @param {string | null | undefined} value
 * @param {number} fallback
 * @returns {number}
 */
export declare function parseZoom(value: string | null | undefined, fallback: number): number;
/**
 * 手書きスタイルの `__TILES_URL__` を配信先へ差し替える（D-002 / D-003）。
 * **組み立てているのは URL だけで、色ではない。**
 * @param {string} styleText
 * @param {string} tilesUrl
 * @returns {{ text: string, replaced: number }}
 */
export declare function applyTilesUrl(styleText: string, tilesUrl: string): {
    text: string;
    replaced: number;
};
/**
 * 傾き（pitch）を読む。読めなければ既定値。MapLibre の範囲（0〜85）へ収める。
 *
 * **3D にしたのに真上から見た絵が出る**、という壊れ方を避けるために要る。
 * 押し出しは傾けて初めて見えるので、`3d` を付けたときは 0 のままにしない。
 * @param {string | null | undefined} value
 * @param {number} fallback
 * @returns {number}
 */
export declare function parsePitch(value: string | null | undefined, fallback: number): number;
/**
 * MapLibre の Map へ渡す設定。
 * **帰属表示と CJK の扱いを、呼ぶ側が忘れられない場所に置く**のがこの関数の役目。
 * @param {{ container: unknown, style: unknown, center: [number, number], zoom: number, hash: boolean, pitch?: number, cooperative?: boolean, ideographFonts?: string }} input
 */
export declare function buildMapOptions(input: {
    container: unknown;
    style: unknown;
    center: [number, number];
    zoom: number;
    hash: boolean;
    pitch?: number;
    cooperative?: boolean;
    ideographFonts?: string;
}): {
    container: unknown;
    style: unknown;
    center: [number, number];
    zoom: number;
    hash: boolean;
    pitch: number;
    localIdeographFontFamily: string;
    attributionControl: {
        compact: boolean;
    };
    cooperativeGestures: boolean;
};
/**
 * スタイルの中の相対 URL（`glyphs` / `sprite`）を、**スタイルの位置から解いて絶対にする**。
 *
 * **本番でだけ壊れた実例がある**（2026-09-27）。`glyphs` を
 * `../glyphs/{fontstack}/{range}.pbf` にしたところ、**MapLibre は
 * 「スタイルの位置」ではなく「頁の位置」で相対 URL を解決した**。
 *
 *     スタイル: https://example.com/mmj-map/styles/modern-dark.json
 *     頁      : https://example.com/mmj-map/venue.html
 *     期待    : https://example.com/mmj-map/glyphs/...
 *     実際    : https://example.com/glyphs/...        ← 404
 *
 * **手元では通っていた。**開発サーバーが `/glyphs` を root に配っていたため
 * （`pnpm serve -- --base=/mmj-map` なら再現できた）。
 *
 * **元のスタイルは書き換えない**（ECC coding-style）。新しい値を返す。
 * **絶対 URL はそのまま**——外を指しているものを勝手に書き換えない。
 *
 * @param {any} style 読み込んだスタイル
 * @param {string} styleUrl そのスタイルを取ってきた URL
 * @returns {any} 新しいスタイル
 */
export declare function resolveStyleUrls(style: any, styleUrl: string): any;
/**
 * 現在地を出すかどうかと、その設定。**属性が無ければ `null`。**
 *
 *   <mmj-map locate>
 *
 * **避難で本当に要るのは「地図」より「いま自分がどこで、どっちを向いているか」。**
 * **GPS は通信が無くても動く**（測位は衛星からで、通信ではない）。
 * つまり**地図さえ手元にあれば、停電でも輻輳でも現在地つきで動ける**。
 * 欠けていた唯一のピースは、**地図のほうがネット越しだった**ことだけ。
 *
 * **勝手に要求しない。**位置情報は、属性で明示されたときだけ出す。
 * 押すまで測位も始めない（開いた瞬間に許可を求める画面は、それだけで閉じられる）。
 *
 * @param {string | null | undefined} attribute `locate` 属性の値（空文字でよい）
 * @returns {{
 *   positionOptions: { enableHighAccuracy: boolean },
 *   trackUserLocation: boolean,
 *   showUserHeading: boolean,
 *   showAccuracyCircle: boolean,
 * } | null}
 */
export declare function buildLocateOptions(attribute: string | null | undefined): {
    positionOptions: {
        enableHighAccuracy: boolean;
    };
    trackUserLocation: boolean;
    showUserHeading: boolean;
    showAccuracyCircle: boolean;
} | null;
/**
 * 全画面ボタンを出すか。**属性があるときだけ。**
 *
 *   <mmj-map fullscreen>
 *
 * 頁の一部に置かれた地図は、**周りの文字より小さいことが多い**。
 * 広げる手段が無いと、**指で動かすたびに周りの文字が邪魔をする**
 * （2026-09-29・地図は全画面で見たいもの、という指摘）。
 *
 * **勝手には出さない。**`locate` と同じで、置く側が決める
 * （地図を並べた頁では、1 枚ずつにボタンが並ぶと騒がしい）。
 *
 * @param {string | null | undefined} attribute
 * @returns {boolean}
 */
export declare function wantsFullscreen(attribute: string | null | undefined): boolean;
/**
 * 目印のポップアップに渡す設定。
 *
 * @param {string} [className]
 * @param {string} [maxWidth] カードのときだけ渡す（既定の 240px では狭い）
 *
 * **閉じるボタンを出さない。** MapLibre の既定は `closeButton: true` で、
 * `position: absolute; right: 0; top: 0` の × が箱の右上に乗る。
 * 「大阪城」のような短い文字だと箱が狭く、**× が文字に重なって潰れて見える**
 * （実測: docs/screenshots/2026-09-16-elements-popup.jpg の「謎の四角」がこれ）。
 *
 * **閉じる手段は奪っていない。**地図を押せば閉じる（`closeOnClick`）。
 * 目印をもう一度押しても閉じる。
 */
export declare function buildPopupOptions(className?: string, maxWidth?: string): {
    offset: number;
    className: string;
    closeButton: boolean;
    closeOnClick: boolean;
    maxWidth?: string | undefined;
};
/**
 * ピン（`<mmj-marker>`）の、読み上げで読まれる名前。
 *
 * **MapLibre の既定は全部「Map marker」**で、ピンが並ぶとどれがどれか分からない（Tab で回ると同じ名前が続く）。
 * 吹き出しの文字を名前にし、動かせるピンには矢印キーで直せることと、動かせる範囲を添える。
 *
 * @param {{ popup: string | null, draggable: boolean, radius: number | null }} marker
 * @returns {string}
 */
export declare function markerLabel({ popup, draggable, radius }: {
    popup: string | null;
    draggable: boolean;
    radius: number | null;
}): string;
/**
 * MapLibre の既定のピン（`<mmj-marker>`）に付ける吹き出しの設定。
 *
 * **持ち上げる量（`offset`）を渡さない。**渡さなければ `Marker#setPopup` が
 * ピンの高さから向きごとの量を入れる。24px 固定では、吹き出しの先が
 * ピンの頭に 10px めり込んでいた（実測・2026-11-04）。
 *
 * 焦点の扱いは `mmj-marker.js` が持つ（**最初から開くときだけ**、焦点を移さない）。
 *
 * @param {string} [className]
 */
export declare function buildMarkerPopupOptions(className?: string): {
    className: string;
    closeButton: boolean;
    closeOnClick: boolean;
    maxWidth?: string | undefined;
};
/**
 * ポップアップに使う色。**すべて `styles/modern-dark.json` に既にある値。**
 *
 * **新しい色を作っていない**（baseline §11）。見た目の方向性は人が決める領域で、
 * ここで足した色はそのまま既成事実になるため、スタイルの正本（D-002）から借りるだけにする。
 * **借りていることはテストで縛ってある**（スタイルに無い値を書いたら落ちる）。
 */
export declare const POPUP_COLORS: {
    /** 地図のパネル面と同じ（`background` / `station-dot` の circle-color） */
    background: string;
    /** 地名ラベルと同じ（`label-place-city` の text-color） */
    text: string;
    /** 道路の線と同じ（`roads-minor` の line-color） */
    border: string;
};
/**
 * 地図の部品（帰属表示・縮尺）を、読み込んだ配色に合わせる CSS。**ここは純粋関数**。
 *
 * MapLibre の既定は**白い箱**で、暗い地図の隅に紙が 2 枚浮いて見える。
 * 吹き出しは D-019 で直したが、**この 2 つは残っていた**
 * （2026-09-25・人が指摘。公開デモ 10 枚すべてで出ていた）。
 *
 * **帰属表示は消さない・薄くしない。**`© OpenStreetMap contributors` は ODbL の条件で
 * あって体裁ではない（`LICENSES.md`）。ここでやるのは
 * **「読める形で地図に馴染ませる」ところまで**で、`display:none` も `opacity` も書かない。
 * **テストで縛ってある**（書いたら落ちる）。
 *
 * 色は吹き出しと同じ 3 つを借りる。`background` には地色ではなく `surface`
 * （ラベルの縁取り色＝**地図に対して読めるために選ばれている色**）が渡ってくる。
 *
 * `className` を分けるのは吹き出しと同じ理由で、**1 ページに配色違いを並べたときに
 * 最初の 1 枚の色が全部へ効く**のを防ぐため（`themes.html` は 6 枚並ぶ）。
 *
 * @param {{ background: string, text: string, border: string }} [colors]
 * @param {string} [className]
 */
export declare function buildControlStyle(colors?: {
    background: string;
    text: string;
    border: string;
}, className?: string): string;
/**
 * ポップアップを暗い地図に合わせる CSS。**ここは純粋関数**（文字列を組むだけ）。
 *
 * MapLibre の既定は白地で、暗い地図の上に置くと紙が 1 枚浮いて見える。
 * **箱だけ暗くしても足りない。**三角（tip）は向きごとに別の辺を `#fff` で塗るので、
 * 8 方向すべてを上書きしないと、開く向きによって白い三角が残る。
 *
 * **色は読み込んだスタイルから借りる**（`palette.js` の `readTheme`）。
 * 以前は暗いスタイルの値を固定で持っていたため、配色が 6 枚になった時点で
 * **明るい地図の上でポップアップだけ暗い箱**になっていた（D-019）。
 *
 * `className` を分けるのは、1 ページに配色違いを並べたときに
 * **最初の 1 枚の色が全部へ効く**のを防ぐため（`themes.html` は 6 枚並ぶ）。
 *
 * @param {{ background: string, text: string, border: string }} [colors]
 * @param {string} [className]
 */
export declare function buildPopupStyle(colors?: {
    background: string;
    text: string;
    border: string;
}, className?: string): string;
/**
 * URL の hash が傾き（pitch）まで持っているかを見る。**ここは純粋関数。**
 *
 * MapLibre の hash は `#zoom/lat/lng/bearing/pitch` の 5 要素。
 * **3 要素しか書かれていない URL を開くと、bearing と pitch が 0 に戻される。**
 * `pitch="60"` と書いてあっても hash が勝つ。
 *
 * その結果、**3D のページを URL で渡すと、渡された側では建物が平らになる**
 * （実測: `3d.html#16/34.7024/135.4959` で立たなかった・2026-09-20）。
 *
 * hash が pitch を持っていないときだけ、属性の pitch を当て直す。
 * **持っているときは触らない。**利用者が URL で指定した角度を奪わないため。
 *
 * @param {string | null | undefined} hash `location.hash`（先頭の `#` は有無どちらでも）
 * @returns {boolean} pitch を持っているなら true
 */
export declare function hashOverridesPitch(hash: string | null | undefined): boolean;
