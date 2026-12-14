/**
 * React の props を、部品へ渡す 3 つに分ける（**DOM を触らない**。判断はここだけ）。
 *
 * - **属性**: `styleUrl="…"` → `style-url="…"`。`true` は付ける、`false` / `null` / `undefined` は付けない
 * - **出来事**: `onMmjRouteChange` → `mmj-route-change`、`onClick` → `click`
 * - **値（プロパティ）**: 部品ごとに決めた名前（`<mmj-route-editor>` の `value` など）。
 *   文字にすると壊れる GeoJSON の物などを、そのまま渡す
 *
 * **部品の属性の一覧をここに持たない。**一覧を持つと、部品に属性を足した日に React だけ遅れる。
 * 名前の書き換えだけにして、何が効くかは部品が決める。
 */

/** React が自分で扱うので、部品へ渡さないもの */
const REACT_OWN = new Set(["children", "key", "ref"]);

/** React の書き方のまま渡すもの（`style` は物、`className` は React が `class` にする） */
const PASS_THROUGH = new Set(["style", "className", "id"]);

/**
 * `styleUrl` → `style-url`。**すでにハイフンが入っている名前はそのまま**（`aria-label`・`data-x`）。
 * @param {string} name
 */
export function toAttributeName(name) {
  if (name.includes("-")) return name;
  return name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

/**
 * `onMmjRouteChange` → `mmj-route-change`。出来事の受け口でなければ `null`。
 * @param {string} name
 * @returns {string | null}
 */
export function toEventName(name) {
  if (!/^on[A-Z]/.test(name)) return null;
  return toAttributeName(name.slice(2)).replace(/^-/, "");
}

/**
 * 属性に書ける形にする。付けないなら `null`。
 *
 * **`true` は `true` のまま渡す。**空の文字にすると、React 19 は要素が同じ名前の口を持つとき
 * （`draggable`・`hidden`）に `node.draggable = ""` と入れ、`false` になって `draggable="false"` が付いた
 * （react.html で確かめて見つけた）。`true` なら React 18 も 19 も、その属性を付ける。
 * @param {unknown} value
 * @returns {string | true | null}
 */
export function toAttributeValue(value) {
  if (value === true) return true;
  if (value === false || value === null || value === undefined) return null;
  // `center={[135.5, 34.69]}` → `"135.5,34.69"`（部品の属性の書き方そのもの）
  if (Array.isArray(value)) return value.join(",");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/**
 * @param {Record<string, unknown>} props
 * @param {readonly string[]} propertyNames 属性ではなく値として渡す名前
 * @returns {{
 *   attributes: Record<string, unknown>,
 *   events: Record<string, Function>,
 *   properties: Record<string, unknown>,
 * }}
 */
export function splitProps(props, propertyNames) {
  /** @type {Record<string, unknown>} */
  const attributes = {};
  /** @type {Record<string, Function>} */
  const events = {};
  /** @type {Record<string, unknown>} */
  const properties = {};
  for (const [name, value] of Object.entries(props)) {
    if (REACT_OWN.has(name)) continue;
    if (propertyNames.includes(name)) {
      // **`null` は「まだ無い」として入れない。**`useState(null)` のまま渡すと、
      // `src` で読んだ経路を空で上書きし、「1 つ戻す」の履歴も消してしまう
      if (value !== undefined && value !== null) properties[name] = value;
      continue;
    }
    const event = toEventName(name);
    if (event !== null) {
      if (typeof value === "function") events[event] = value;
      continue;
    }
    if (PASS_THROUGH.has(name)) {
      if (value !== undefined && value !== null) attributes[name] = value;
      continue;
    }
    const text = toAttributeValue(value);
    if (text !== null) attributes[toAttributeName(name)] = text;
  }
  return { attributes, events, properties };
}

/**
 * 描いたあとに、要素へ直接書く属性。
 *
 * **React 19 は、要素が同じ名前の口を持つと、属性ではなくその口へ入れる**（`<mmj-track>` の `speed`、
 * `<mmj-map>` の `accent`）。部品は属性を読むので、`speed={50}` が効かず自動の速さになった
 * （react.html で確かめて見つけた）。React に任せたうえで、属性が違っていれば書き直す。
 *
 * @param {readonly string[]} previous 前に描いたときの属性の名前
 * @param {Record<string, unknown>} attributes `splitProps` の `attributes`
 * @param {(name: string) => string | null} read 要素がいま持つ属性
 * @returns {{ set: [string, string][], remove: string[] }}
 */
export function attributeEdits(previous, attributes, read) {
  /** @type {[string, string][]} */
  const set = [];
  for (const [name, value] of Object.entries(attributes)) {
    if (PASS_THROUGH.has(name)) continue;
    const current = read(name);
    // `true` は「付いている」ことだけが意味を持つ（React が "true" と書いても、"" と書いても同じ）
    if (value === true) {
      if (current === null) set.push([name, ""]);
    } else if (current !== String(value)) {
      set.push([name, String(value)]);
    }
  }
  const remove = previous.filter((name) => !(name in attributes) && read(name) !== null);
  return { set, remove };
}

/**
 * 値を部品へ入れ直すか。**同じものを入れ直さない。**
 *
 * `<mmj-route-editor>` は `value` を入れ直すと「1 つ戻す」の履歴を消す。
 * 受け取った GeoJSON をそのまま state に入れて戻す書き方（React でよくある形）でも、
 * 中身が同じなら入れ直さないので、履歴は消えず、出来事の往復も止まる。
 *
 * @param {unknown} previous 前に描いたときの props の値
 * @param {unknown} next 今回の props の値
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
