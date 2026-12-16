/**
 * その配色の CSS を `<head>` に 1 枚だけ入れ、使うクラス名を返す。
 *
 * **配色ごとに分ける。**1 枚を共有すると、配色違いの地図を並べたとき
 * 最初の 1 枚の色が全部へ効く（`themes.html` は 6 枚並ぶ）。
 *
 * 接頭辞を `mmj-ctrl` にするのは、**吹き出しと同じ色でも CSS が別**だから。
 * 名前が同じだと片方の `<style>` しか入らない。
 *
 * @param {{ background: string, text: string, border: string }} colors
 * @returns {string} 地図の入れ物に付けるクラス名
 */
export declare function ensureControlContrast(colors: {
    background: string;
    text: string;
    border: string;
}): string;
