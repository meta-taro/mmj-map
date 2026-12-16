/**
 * 年ごとの数を時間で動かす（`<mmj-timeline>`）の判断。DOM は触らない。
 *
 * 動かす側（塗り分け・グラフ）は、列の名前に `{time}` を書いておく（`co2_{time}`）。
 * 今の年が変わると、`{time}` を置き換えた列を読み直す。
 */

/** 並べる年の上限。書き間違い（1 年刻みで 1 万年など）で頁を止めない */
const MAX_FRAMES = 2000;

/**
 * 並ぶ年（区切り）を作る。
 *
 * - `frames` を書けば、そのまま（飛び飛びの年・年でない区切りにも使える）
 * - 無ければ `from`〜`to` を `step` ずつ。割り切れなくても `to` を最後に入れる
 * - 読めなければ空
 *
 * @param {{ frames?: string | null, from?: string | null, to?: string | null, step?: string | null }} input
 * @returns {string[]}
 */
export function parseFrames(input) {
  if (typeof input.frames === "string" && input.frames.trim() !== "") {
    return input.frames
      .split(",")
      .map((part) => part.trim())
      .filter((part) => part !== "");
  }
  if (input.from == null || input.to == null) return [];
  const from = Number(input.from);
  const to = Number(input.to);
  const step = input.step == null || input.step === "" ? 1 : Number(input.step);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return [];
  if (!(step > 0) || to < from || (to - from) / step > MAX_FRAMES) return [];

  /** @type {string[]} */
  const frames = [];
  for (let value = from; value <= to; value += step) frames.push(String(value));
  if (frames.at(-1) !== String(to)) frames.push(String(to));
  return frames;
}

/**
 * 次（`direction` 1）か前（-1）の区切り。端では止まる。`loop` なら頭へ戻る。
 * 並びに無い値からは、頭から始める。
 *
 * @param {string[]} frames
 * @param {string} current
 * @param {1 | -1} direction
 * @param {boolean} loop
 */
export function stepFrame(frames, current, direction, loop) {
  const index = frames.indexOf(current);
  if (index === -1) return frames[0] ?? current;
  const next = index + direction;
  if (next >= frames.length) return loop ? (frames[0] ?? current) : (frames.at(-1) ?? current);
  if (next < 0) return frames[0] ?? current;
  return frames[next] ?? current;
}

/**
 * `{time}` を今の区切りで置き換える。
 * @param {string} template
 * @param {string} time
 */
export function fillTemplate(template, time) {
  return template.replaceAll("{time}", time);
}

/**
 * 属性のうち `{time}` を含むもの（名前 → 書かれた型）。
 * **置き手が「年で変わる」と書いた所だけを動かす。**ほかの属性には触らない。
 *
 * @param {Iterable<{ name: string, value: string }>} attributes
 * @returns {Map<string, string>}
 */
export function pickTemplates(attributes) {
  /** @type {Map<string, string>} */
  const picked = new Map();
  for (const { name, value } of attributes) if (value.includes("{time}")) picked.set(name, value);
  return picked;
}

/**
 * 操作盤を、右下の帰属表示の上へどれだけ上げるか（px）。
 * **横に重なるときだけ上げる。**狭い画面では出典が折れて左端まで届き、操作盤の釦を隠す。
 *
 * @param {{ left: number, right: number }} panel
 * @param {{ left: number, right: number, height: number }} corner
 * @param {number} gap
 */
export function liftAbove(panel, corner, gap) {
  const overlaps = corner.left < panel.right && panel.left < corner.right;
  return overlaps ? corner.height + gap : 0;
}
