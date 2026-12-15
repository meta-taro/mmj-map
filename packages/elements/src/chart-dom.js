/**
 * `<mmj-chart>` の 1 つ分のグラフを SVG で描く。判断は `chart.js` にある。
 */
import { barHeights, describeItem, pieSlices } from "./chart.js";

const SVG = "http://www.w3.org/2000/svg";
/** 棒 1 本の幅と、棒のあいだ（px） */
const BAR_WIDTH = 9;
const BAR_GAP = 2;
/** 物差しを超えた印の高さ（px）。棒の上に空けておく */
const CAP = 4;

/**
 * @param {string} name
 * @param {Record<string, string | number>} attributes
 */
function svgElement(name, attributes) {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  return node;
}

/**
 * 円の上の点（0〜1 の割合、12 時から時計回り）。
 * @param {number} share
 * @param {number} radius
 */
function pointOn(share, radius) {
  const angle = share * 2 * Math.PI - Math.PI / 2;
  return [radius + radius * Math.cos(angle), radius + radius * Math.sin(angle)];
}

/**
 * @param {import("./chart.js").ChartItem} item
 * @param {{ max: number, size: number, outline: string }} options
 */
function drawBars(item, options) {
  const heights = barHeights(
    item.values.map((entry) => entry.value),
    options.max,
    options.size,
  );
  const width = item.values.length * (BAR_WIDTH + BAR_GAP) - BAR_GAP;
  const full = CAP + options.size + 1;
  const svg = svgElement("svg", { width, height: full, viewBox: `0 0 ${width} ${full}` });
  item.values.forEach((entry, index) => {
    const height = heights[index];
    if (height === null || height === undefined) return;
    // **物差しを超えた棒には、上に印を付ける。**枠で止めただけだと、上限ちょうどの値に見える
    if (entry.value !== null && entry.value > options.max) {
      const x = index * (BAR_WIDTH + BAR_GAP);
      svg.append(
        svgElement("path", {
          d: `M${x},${CAP} L${x + BAR_WIDTH / 2},0 L${x + BAR_WIDTH},${CAP} Z`,
          fill: options.outline,
        }),
      );
    }
    svg.append(
      svgElement("rect", {
        x: index * (BAR_WIDTH + BAR_GAP),
        y: CAP + options.size - height,
        width: BAR_WIDTH,
        height,
        fill: entry.color,
        // **縁を付ける。**地図の色と棒の色が近いと、棒が地図に溶ける
        stroke: options.outline,
        "stroke-width": 0.75,
      }),
    );
  });
  // 地面の線。**棒がどこから立っているか**が無いと、短い棒が宙に浮いて見える
  const ground = CAP + options.size + 0.5;
  svg.append(svgElement("line", { x1: 0, x2: width, y1: ground, y2: ground, stroke: options.outline }));
  return { svg, width, height: full };
}

/**
 * @param {import("./chart.js").ChartItem} item
 * @param {{ size: number, outline: string }} options
 */
function drawPie(item, options) {
  const radius = options.size / 2;
  const svg = svgElement("svg", { width: options.size, height: options.size, viewBox: `0 0 ${options.size} ${options.size}` });
  for (const slice of pieSlices(item.values)) {
    if (slice.end - slice.start >= 0.9999) {
      svg.append(svgElement("circle", { cx: radius, cy: radius, r: radius, fill: slice.color }));
      continue;
    }
    const [x0, y0] = pointOn(slice.start, radius);
    const [x1, y1] = pointOn(slice.end, radius);
    const large = slice.end - slice.start > 0.5 ? 1 : 0;
    svg.append(
      svgElement("path", {
        d: `M${radius},${radius} L${x0},${y0} A${radius},${radius} 0 ${large} 1 ${x1},${y1} Z`,
        fill: slice.color,
      }),
    );
  }
  svg.append(
    svgElement("circle", { cx: radius, cy: radius, r: radius - 0.5, fill: "none", stroke: options.outline, "stroke-width": 1 }),
  );
  return { svg, width: options.size, height: options.size };
}

/**
 * グラフ 1 つ分の要素。**キーボードで届き、値を読み上げられる**（色だけでは伝わらない）。
 * マウスを載せたときも同じ文が出る。
 *
 * @param {import("./chart.js").ChartItem} item
 * @param {{ kind: "bar" | "pie", max: number, size: number, unit: string, outline: string }} options
 */
export function renderChart(item, options) {
  const box = document.createElement("div");
  box.className = "mmj-chart-item";
  box.setAttribute("role", "img");
  box.tabIndex = 0;
  const size = updateChart(box, item, options);
  return { element: box, ...size };
}

/**
 * **描いてある要素の中身だけを差し替える。**年を送るたびに要素ごと作り直すと、
 * Tab で止まっていた人の居場所が消え、読み上げも頭からやり直しになる。
 *
 * @param {HTMLElement} box
 * @param {import("./chart.js").ChartItem} item
 * @param {{ kind: "bar" | "pie", max: number, size: number, unit: string, outline: string }} options
 */
export function updateChart(box, item, options) {
  const drawn = options.kind === "pie" ? drawPie(item, options) : drawBars(item, options);
  const label = describeItem(item, options.unit);
  box.setAttribute("aria-label", label);
  box.title = label;
  // **大きさをグラフに合わせる。**合わせないと、Tab で止まったときの枠がグラフより広く出る
  // （手元で 26px の円に 36px の枠が出た。地図の目印に左右 5px の余白が付いていた）
  box.style.width = `${drawn.width}px`;
  box.style.height = `${drawn.height}px`;
  box.style.padding = "0";
  box.style.boxSizing = "content-box";
  box.style.lineHeight = "0";
  box.style.cursor = "default";
  box.style.outlineOffset = "2px";
  box.replaceChildren(drawn.svg);
  return { width: drawn.width, height: drawn.height };
}

/**
 * 凡例の中身。**色だけ出しても、何の色かは誰にも分からない。**
 *
 * @param {string} title
 * @param {{ label: string, color: string }[]} entries
 * @param {{ background: string, text: string, border: string }} colors
 * @param {string} [note] 物差しの説明（「棒の高さは全部の国で同じ物差し」など）
 */
export function renderChartLegend(title, entries, colors, note) {
  const box = document.createElement("div");
  box.className = "mmj-chart-legend";
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", `凡例 ${title}`);
  box.style.cssText =
    `background:${colors.background};color:${colors.text};` +
    `border:1px solid ${colors.border};border-radius:6px;` +
    "padding:6px 8px;font:12px/1.5 system-ui,-apple-system,'Segoe UI'," +
    "'Hiragino Sans','Noto Sans JP',sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.35);";
  const heading = document.createElement("div");
  heading.textContent = title;
  heading.style.cssText = "font-weight:600;margin-bottom:4px;";
  box.append(heading);
  for (const entry of entries) {
    const row = document.createElement("div");
    row.style.cssText = "display:flex;align-items:center;gap:6px;";
    const chip = document.createElement("span");
    chip.style.cssText =
      `display:inline-block;width:14px;height:14px;border-radius:3px;background:${entry.color};` +
      `border:1px solid ${colors.border};flex:none;`;
    const text = document.createElement("span");
    text.textContent = entry.label;
    row.append(chip, text);
    box.append(row);
  }
  if (note) {
    const small = document.createElement("div");
    small.textContent = note;
    small.style.cssText = "margin-top:4px;opacity:.8;font-size:11px;";
    box.append(small);
  }
  return box;
}
