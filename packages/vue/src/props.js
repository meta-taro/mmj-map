/**
 * Vue の属性（`attrs`）を、部品へ渡す 2 つに分ける（**DOM を触らない**。判断はここだけ）。
 *
 * - **属性**: `styleUrl="…"` → `style-url="…"`。`true` は付ける、`false` / `null` / `undefined` は付けない
 * - **値（プロパティ）**: 部品ごとに決めた名前（`<mmj-route-editor>` の `value` など）。
 *   文字にすると壊れる GeoJSON の物などを、そのまま渡す
 *
 * **出来事はここで扱わない。**`@mmj-route-change` は Vue が `onMmjRouteChange` にし、描くときに
 * `mmj-route-change` の受け口として要素へ付ける（Vue 3 が自分でやる）。関数のまま素通しにする。
 *
 * **部品の属性の一覧をここに持たない。**一覧を持つと、部品に属性を足した日に Vue だけ遅れる。
 *
 * `@mmj-map/react` の `props.js` と、名前の書き換え・値の入れ直しの判断は同じ。
 * 2 つのパッケージは別々に出すので、共有のために部品（`@mmj-map/elements`）へ置くと
 * 部品の版に引きずられる。**数十行なので、それぞれが持つ**（試験もそれぞれにある）。
 */

/** Vue が自分で扱うので、そのまま渡すもの（`class` と `style` は Vue が混ぜる） */
const PASS_THROUGH = new Set(["class", "style", "id"]);

/**
 * `styleUrl` → `style-url`。**すでにハイフンが入っている名前はそのまま**（`aria-label`・`data-x`）。
 * @param {string} name
 */
export function toAttributeName(name) {
  if (name.includes("-")) return name;
  return name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

/**
 * 出来事の受け口か（`onMmjReady`・`onClick`）。Vue のテンプレートの `@mmj-ready` もこの形で届く。
 * @param {string} name
 * @param {unknown} value
 */
export function isListener(name, value) {
  return /^on[A-Z]/.test(name) && (typeof value === "function" || Array.isArray(value));
}

/**
 * 属性に書ける形にする。付けないなら `null`。
 *
 * **`false` を落とすのはここでやる。**Vue 3 は、知らない属性の `false` を `"false"` という文字で付ける。
 * 部品は「属性があるか」で読む（`fit`・`hash`）ので、`fit="false"` は**有効**になってしまう。
 *
 * **`true` は `true` のまま渡す。**`^` で属性として書かせるので、`fit="true"` のように付く
 * （部品は「付いているか」だけを読む）。
 * @param {unknown} value
 * @returns {string | true | null}
 */
export function toAttributeValue(value) {
  if (value === true) return true;
  if (value === false || value === null || value === undefined) return null;
  // `:center="[135.5, 34.69]"` → `"135.5,34.69"`（部品の属性の書き方そのもの）
  if (Array.isArray(value)) return value.join(",");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/**
 * @param {Record<string, unknown>} attrs
 * @param {readonly string[]} propertyNames 属性ではなく値として渡す名前
 * @returns {{ attributes: Record<string, unknown>, properties: Record<string, unknown> }}
 */
export function splitAttrs(attrs, propertyNames) {
  /** @type {Record<string, unknown>} */
  const attributes = {};
  /** @type {Record<string, unknown>} */
  const properties = {};
  for (const [name, value] of Object.entries(attrs)) {
    if (propertyNames.includes(name)) {
      // **`null` は「まだ無い」として入れない。**`ref(null)` のまま渡すと、
      // `src` で読んだ経路を空で上書きし、「1 つ戻す」の履歴も消してしまう
      if (value !== undefined && value !== null) properties[name] = value;
      continue;
    }
    if (isListener(name, value)) {
      attributes[name] = value;
      continue;
    }
    if (PASS_THROUGH.has(name)) {
      if (value !== undefined && value !== null) attributes[name] = value;
      continue;
    }
    const text = toAttributeValue(value);
    // **`^` を付けて、必ず属性として書かせる。**Vue は要素が同じ名前の口を持つと（`<mmj-track>` の `speed`、
    // `<mmj-map>` の `accent`）属性ではなく口へ入れ、部品は属性を読むので効かなかった（vue.html で見つけた）
    if (text !== null) attributes[`^${toAttributeName(name)}`] = text;
  }
  return { attributes, properties };
}

/**
 * 値を部品へ入れ直すか。**同じものを入れ直さない。**
 *
 * `<mmj-route-editor>` は `value` を入れ直すと「1 つ戻す」の履歴を消す。
 * `v-model` で受け取った GeoJSON がそのまま戻ってきても、中身が同じなら入れ直さないので、
 * 履歴は消えず、出来事の往復も止まる。
 *
 * @param {unknown} previous 前に描いたときの値
 * @param {unknown} next 今回の値
 * @param {unknown} current 部品がいま持っている値
 */
export function shouldAssign(previous, next, current) {
  if (Object.is(previous, next)) return false;
  return sameJson(next, current) === false;
}

/** @param {unknown} a @param {unknown} b */
function sameJson(a, b) {
  // **関数は中身を比べられない。**文字にすると両方 `undefined` になり「同じ」と読めてしまうので、
  // 新しい関数（閉じ込めた値が変わったもの）が入らなくなる。関数は「違う」として入れる
  if (typeof a === "function" || typeof b === "function") return false;
  try {
    const left = typeof a === "string" ? JSON.parse(a) : a;
    return JSON.stringify(left) === JSON.stringify(b);
  } catch {
    // 読めない文字は「違う」として部品へ渡す（部品が空の経路にして、理由を出す）
    return false;
  }
}
