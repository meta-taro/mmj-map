/**
 * `<mmj-floor>` の組み立て。**決めごとは持たない**（`floor-view.js` と `floor-route.js` から受け取るだけ）。
 *
 * 図は `<img>`（zumen の土台）と、同じ viewBox の `<svg>`（MMJ の線）を、1 つの箱に重ねる。
 * 広げるときは箱ごと動かすので、図と線がずれない。
 */
import { ROUTE_DEFAULTS } from "./route.js";
import { spreadBadges } from "./floor-view.js";

const SVG = "http://www.w3.org/2000/svg";
const STYLE_ID = "mmj-floor-style";

/**
 * 線の太さ（画面の px）。地図の道案内と同じ太さ。**図を広げても太らないよう、描くたびに図の単位へ直す。**
 * `vector-effect: non-scaling-stroke` は使わない。外側の箱を CSS で広げた分は打ち消さず、
 * 2.5 倍で線が 12px に太った（携帯の幅で実際に）。
 */
const LINE_PX = 5;
const CASING_PX = 9;
/** 番号の丸の半径と、矢印の大きさ（画面の px）。広げても同じ大きさで見えるよう、描くたびに図の単位へ直す */
export const BADGE_PX = 11;

/** 札どうしのすき間（画面の px） */
const BADGE_GAP_PX = 3;
export const ARROW_PX = 7;

/**
 * 明るい表示と暗い表示の色。**字は地に対して 4.5:1 以上、枠は 3:1 以上**（WCAG AA）。
 * 線の色は地図の道案内と同じ（`<mmj-route>` の既定）。
 */
const CSS = `
.mmj-floor{--mmj-floor-bg:#ffffff;--mmj-floor-text:#1b1f24;--mmj-floor-muted:#4a5058;--mmj-floor-edge:#767c85;
  display:block;color:var(--mmj-floor-text);background:var(--mmj-floor-bg);font:inherit;line-height:1.6}
.mmj-floor[data-theme="dark"]{--mmj-floor-bg:#16191e;--mmj-floor-text:#f1f3f5;--mmj-floor-muted:#c3c8cf;--mmj-floor-edge:#8d949e}
.mmj-floor-pick{display:flex;flex-wrap:wrap;gap:.5rem 1rem;align-items:center;margin:0 0 .5rem}
.mmj-floor-field{display:inline-flex;flex-wrap:wrap;gap:.5rem;align-items:center;max-width:100%}
.mmj-floor-pick label{display:inline-flex;align-items:center;gap:.4rem;min-height:36px}
.mmj-floor-pick select{min-height:36px;padding:0 .4rem;font:inherit;color:var(--mmj-floor-text);
  background:var(--mmj-floor-bg);border:1px solid var(--mmj-floor-edge);border-radius:6px;max-width:100%}
.mmj-floor-pick input[type="checkbox"]{width:20px;height:20px;margin:0;accent-color:${ROUTE_DEFAULTS.color}}
.mmj-floor-pick input[type="search"]{min-height:36px;width:9em;max-width:100%;padding:0 .4rem;font:inherit;
  color:var(--mmj-floor-text);background:var(--mmj-floor-bg);border:1px solid var(--mmj-floor-edge);border-radius:6px}
.mmj-floor-pick input[type="search"]::placeholder{color:var(--mmj-floor-muted);opacity:1}
.mmj-floor-pick [hidden]{display:none}
.mmj-floor-frame{position:relative;overflow:hidden;border:1px solid var(--mmj-floor-edge);border-radius:8px;
  touch-action:pan-x pan-y;cursor:default;user-select:none;-webkit-user-select:none}
.mmj-floor-frame[data-zoomed]{touch-action:none;cursor:grab}
.mmj-floor-stage{position:relative;transform-origin:0 0}
.mmj-floor-stage img,.mmj-floor-stage svg{display:block;width:100%;height:auto}
.mmj-floor-stage svg{position:absolute;inset:0;height:100%;overflow:visible;pointer-events:none}
.mmj-floor-zoom{position:absolute;right:8px;bottom:8px;display:flex;gap:4px}
.mmj-floor-zoom button{min-width:36px;min-height:36px;padding:0 .5rem;font:inherit;font-weight:700;
  color:var(--mmj-floor-text);background:var(--mmj-floor-bg);border:1px solid var(--mmj-floor-edge);border-radius:6px;cursor:pointer}
.mmj-floor-zoom button[aria-disabled="true"]{color:var(--mmj-floor-muted);cursor:default}
.mmj-floor :focus-visible{outline:3px solid var(--mmj-floor-text);outline-offset:2px}
.mmj-floor-title{margin:.6rem 0 .2rem;font-weight:700}
.mmj-floor-notice{margin:0 0 .5rem;padding:.4rem .6rem;font-weight:700;border-left:4px solid var(--mmj-floor-text)}
.mmj-floor-notice[hidden]{display:none}
.mmj-floor-steps{margin:0;padding-left:1.6rem}
.mmj-floor-steps li{margin:.15rem 0}
.mmj-floor-arrive{display:block;color:var(--mmj-floor-muted)}
@media (forced-colors: active){.mmj-floor-zoom button{border-color:ButtonText}}
`;

function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.append(style);
}

/**
 * @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag
 * @param {Record<string, string>} [attrs]
 * @param {string} [text]
 * @returns {HTMLElementTagNameMap[K]}
 */
function html(tag, attrs = {}, text) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, value);
  if (text !== undefined) element.textContent = text;
  return element;
}

/**
 * @param {string} tag
 * @param {Record<string, string | number>} [attrs]
 * @returns {SVGElement}
 */
function svg(tag, attrs = {}) {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, String(value));
  return /** @type {SVGElement} */ (element);
}

/**
 * 部品の中身を組み立てる。
 *
 * @param {HTMLElement} host
 * @param {[number, number, number, number]} viewBox
 */
export function buildFloor(host, viewBox) {
  ensureStyle();
  host.classList.add("mmj-floor");
  // name は頁の中の form に入れられたときの送り先の名前（入れられなくても、ブラウザが欄を見分けるのに使う）
  const from = html("select", { name: "mmj-floor-from" });
  const to = html("select", { name: "mmj-floor-to" });
  const stepFree = html("input", { type: "checkbox", name: "mmj-floor-step-free" });
  // 探す欄は、選択肢が多い施設でだけ出す（出すかどうかは部品が決める）
  const fromSearch = html("input", { type: "search", "aria-label": "出発を名前で探す", placeholder: "名前で探す", hidden: "" });
  const toSearch = html("input", { type: "search", "aria-label": "行き先を名前で探す", placeholder: "名前で探す", hidden: "" });
  const fromLabel = html("label", {}, "出発");
  fromLabel.append(from);
  const toLabel = html("label", {}, "行き先");
  toLabel.append(to);
  const stepLabel = html("label");
  stepLabel.append(stepFree, "段差なし（エレベーター）");
  const pick = html("div", { class: "mmj-floor-pick" });
  const fromField = html("div", { class: "mmj-floor-field" });
  fromField.append(fromLabel, fromSearch);
  const toField = html("div", { class: "mmj-floor-field" });
  toField.append(toLabel, toSearch);
  pick.append(fromField, toField, stepLabel);

  const image = html("img", { alt: "", draggable: "false" });
  const overlay = svg("svg", { viewBox: viewBox.join(" "), role: "img", preserveAspectRatio: "none" });
  const stage = html("div", { class: "mmj-floor-stage" });
  stage.append(image, overlay);
  const zoomIn = html("button", { type: "button", "aria-label": "図を広げる" }, "＋");
  const zoomOut = html("button", { type: "button", "aria-label": "図を縮める" }, "－");
  const reset = html("button", { type: "button" }, "元の大きさ");
  const zoom = html("div", { class: "mmj-floor-zoom" });
  zoom.append(zoomIn, zoomOut, reset);
  const frame = html("div", {
    class: "mmj-floor-frame",
    tabindex: "0",
    role: "group",
    "aria-label": "案内図。矢印キーで動かし、＋と－で広げ縮めます",
  });
  frame.append(stage, zoom);

  // 非常口への道を出すあいだだけ出す注意の文（部品が出し入れする）
  const notice = html("p", { class: "mmj-floor-notice", hidden: "" });
  const title = html("p", { class: "mmj-floor-title", "aria-live": "polite" });
  const steps = html("ol", { class: "mmj-floor-steps" });
  host.replaceChildren(pick, notice, frame, title, steps);
  return { from, to, fromSearch, toSearch, stepFree, frame, stage, image, overlay, zoomIn, zoomOut, reset, notice, title, steps };
}

/** @typedef {ReturnType<typeof buildFloor>} FloorParts */

/**
 * 選択肢を入れ直す。件数の行（`heading`）は選べない行として先頭に置き、それを選んだ形で出す。
 *
 * @param {HTMLSelectElement} select
 * @param {{ heading: string | null, options: { value: string, label: string }[] }} list
 * @param {string} chosen
 */
export function fillChoices(select, list, chosen) {
  const options = list.options.map((option) => html("option", { value: option.value }, option.label));
  if (list.heading === null) {
    select.replaceChildren(...options);
    select.value = chosen;
    return;
  }
  const heading = html("option", { value: "", disabled: "" }, list.heading);
  select.replaceChildren(heading, ...options);
  heading.selected = true;
}

/**
 * 線・矢印・番号を描き直す。`unit` は図の 1 単位が画面で何 px か（広げた倍率込み）。
 *
 * @param {SVGElement} overlay
 * @param {{ line: string, arrows: { x: number, y: number, angle: number }[], steps: { number: number, x: number, y: number }[], goal: { x: number, y: number } | null, label: string, unit: number }} drawing
 */
export function drawRoute(overlay, drawing) {
  overlay.setAttribute("aria-label", drawing.label);
  if (drawing.line === "") return void overlay.replaceChildren();
  const px = (/** @type {number} */ value) => value / drawing.unit;
  const stroke = { fill: "none", "stroke-linejoin": "round", "stroke-linecap": "round" };
  const casing = svg("polyline", { ...stroke, points: drawing.line, stroke: ROUTE_DEFAULTS.casingColor, "stroke-width": px(CASING_PX) });
  const line = svg("polyline", { ...stroke, points: drawing.line, stroke: ROUTE_DEFAULTS.color, "stroke-width": px(LINE_PX) });
  const size = px(ARROW_PX);
  const arrows = drawing.arrows.map((arrow) =>
    svg("path", {
      d: `M ${-size} ${-size} L ${size * 0.6} 0 L ${-size} ${size}`,
      fill: "none",
      stroke: ROUTE_DEFAULTS.casingColor,
      "stroke-width": px(2.5),
      "stroke-linejoin": "round",
      transform: `translate(${arrow.x} ${arrow.y}) rotate(${arrow.angle})`,
    }),
  );
  const goal = drawing.goal
    ? [svg("circle", { cx: drawing.goal.x, cy: drawing.goal.y, r: px(7), fill: "#FFFFFF", stroke: ROUTE_DEFAULTS.casingColor, "stroke-width": px(3) })]
    : [];
  // 縮めた図では、図の上で離れた札も画面では重なる。画面の上で札 1 つぶん＋すき間を空けて置き直す
  const badges = spreadBadges(drawing.steps, px(BADGE_PX * 2 + BADGE_GAP_PX)).map((step) => {
    const group = svg("g", { transform: `translate(${step.x} ${step.y})` });
    const text = svg("text", {
      "text-anchor": "middle",
      "dominant-baseline": "central",
      "font-size": px(13),
      "font-weight": 700,
      fill: "#FFFFFF",
    });
    text.textContent = String(step.number);
    group.append(svg("circle", { r: px(BADGE_PX), fill: ROUTE_DEFAULTS.casingColor, stroke: "#FFFFFF", "stroke-width": px(2) }), text);
    return group;
  });
  overlay.replaceChildren(casing, line, ...arrows, ...goal, ...badges);
}

/** 上下の道で着く所の前に置く語 */
export const ARRIVE_LABEL = "着く所：";

/**
 * 手順の文を並べる。**図の番号と同じ順・同じ数**（図の ① と文の 1. が食い違わない）。
 * 上下の道で着く所があれば、文の下に添える（文には降りる階が書いてないため）。
 *
 * @param {HTMLOListElement} list
 * @param {readonly { text: string, arrive?: string }[]} steps
 */
export function renderSteps(list, steps) {
  list.replaceChildren(
    ...steps.map((step) => {
      const item = html("li", {}, step.text);
      if (step.arrive) item.append(html("span", { class: "mmj-floor-arrive" }, `${ARRIVE_LABEL}${step.arrive}`));
      return item;
    }),
  );
}
