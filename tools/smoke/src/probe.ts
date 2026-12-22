/**
 * 頁の中で測る式と、その読み取り。**測るだけで、合否は決めない**（決めるのは `checks.ts`）。
 *
 * **文字列で書くしかない。**CDP の `Runtime.evaluate` へ渡すので、
 * ここだけは頁の中で動く JavaScript をそのまま持つ。
 * **その代わり、返ってきたものは必ずこちらで検算する**（`readProbe`）。
 */
import type { FocusRing, MapFit, PinReport, Stage, TapTarget, TextSample } from "./checks.js";

export interface Probe {
  readonly scrollWidth: number;
  readonly clientWidth: number;
  readonly stage: Stage | null;
  readonly taps: readonly TapTarget[];
  readonly skipLink: boolean;
  readonly skipTarget: boolean;
  readonly headings: readonly number[];
  readonly pins: readonly PinReport[];
  readonly focusInPopup: boolean;
  readonly texts: readonly TextSample[];
  readonly rings: readonly FocusRing[];
  readonly maps: readonly MapFit[];
}

/**
 * 頁の中で走る式。**JSON の文字列を返す。**
 *
 * - 押す的は**見えているものだけ**（`hidden` や `display:none` を数えない）
 * - 地図の入れ物は `.map-area`（道具の頁）か `.lp-stage`（読み物の頁）
 * - 飛ぶ先は `href="#..."` が指す要素の実在で見る（**リンクだけあって着かないのが一番悪い**）
 */
export const PROBE = `(() => {
  const box = (el) => el.getBoundingClientRect();
  // **Tab で届いたときだけ開く箱（clip-path: inset(50%) で 1px に畳んだもの）の中は、
  // 指やマウスの的ではない。**畳んだ大きさで測ると「1x36」と出て、必ず落ちる。
  // 開いたときの大きさは、部品の側で 36px 以上にしてある（地図の上の点や線の一覧）
  const folded = (el) => {
    for (let at = el; at !== null; at = at.parentElement) {
      if (getComputedStyle(at).clipPath === 'inset(50%)') return true;
    }
    return false;
  };
  const shown = (el) => {
    const r = box(el);
    return r.width > 0 && r.height > 0 && !folded(el);
  };

  const area = document.querySelector('.map-area');
  const lp = document.querySelector('.lp-stage');
  const target = area ?? lp;
  const stage = target === null ? null : {
    kind: area === null ? 'lp-stage' : 'map-area',
    top: box(target).top + window.scrollY,
    height: box(target).height,
  };

  // **文の中のリンクは見ない。**「詳しくは<a>導入手順</a>を見てください」の
  // リンクを 36px にすると、行間が壊れて文が読めなくなる。
  // WCAG 2.5.8 も「文中に置かれたもの」を的の大きさの対象から外している。
  // 見分け方は**親から <a> の文字を引いて、残りがあるか**——
  // 残れば文の中、残らなければリンクだけの並び（＝的として扱う）。
  // **親は文を入れる要素に限る。**body 直下のスキップリンクまで
  // 「文の中」と見なしてしまい、**24px の的を見逃していた**（実測・2026-09-30）
  // ※この式は文字列として渡すので、**中でバッククォートを使わないこと**
  const PROSE = new Set(['P', 'LI', 'TD', 'TH', 'DD', 'DT', 'FIGCAPTION', 'BLOCKQUOTE',
    'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'SUMMARY']);
  const inProse = (el) => {
    if (el.tagName !== 'A') return false;
    const parent = el.parentElement;
    if (parent === null || !PROSE.has(parent.tagName)) return false;
    const links = [...parent.querySelectorAll('a')].map((a) => a.textContent ?? '').join('');
    return (parent.textContent ?? '').replace(links, '').trim() !== '';
  };

  const taps = [...document.querySelectorAll('a[href], button, summary, [role="button"]')]
    .filter((el) => shown(el) && !inProse(el))
    .map((el) => ({
      label: (el.getAttribute('aria-label') ?? el.textContent ?? el.tagName).trim().slice(0, 24),
      width: box(el).width,
      height: box(el).height,
    }));

  const skip = document.querySelector('.skip-link, .lp-skip');
  const to = skip === null ? null : (skip.getAttribute('href') ?? '').slice(1);

  // **開いている吹き出しを、いちばん近いピンと組にして測る。**
  // <mmj-marker> 要素からはたどれない（<mmj-map> は描くときに子を DOM から外す）。
  // ピンの絵（svg）が 60px より遠い吹き出しは、ピンの無いもの（店のカードなど）として見ない。
  // 地図が出ていない頁では 0 件になる。数えた数は cli.ts が出す
  const PAIR_MAX = 60;
  const shapes = [...document.querySelectorAll('.maplibregl-marker svg')].filter(shown).map(box);
  const pins = [...document.querySelectorAll('.maplibregl-popup')].flatMap((root) => {
    const tip = root.querySelector('.maplibregl-popup-tip');
    const content = root.querySelector('.maplibregl-popup-content');
    const frame = root.closest('.maplibregl-map');
    if (!tip || !content || !frame) return [];
    const t = box(tip), c = box(content), f = box(frame);
    const tipX = (t.left + t.right) / 2;
    const near = shapes
      .map((s) => ({ s, d: Math.hypot((s.left + s.right) / 2 - tipX, s.top - t.bottom) }))
      .sort((a, b) => a.d - b.d)[0];
    if (!near || near.d > PAIR_MAX) return [];
    const s = near.s;
    const text = root.querySelector('.mmj-popup-text');
    const anchor = ([...root.classList].find((name) => name.startsWith('maplibregl-popup-anchor-')) || '')
      .replace('maplibregl-popup-anchor-', '');
    return [{
      label: ((text && text.textContent) || '').trim().slice(0, 24),
      anchor,
      offsetX: tipX - (s.left + s.right) / 2,
      gap: s.top - t.bottom,
      overflow: Math.max(0, f.left - c.left, c.right - f.right, f.top - c.top),
    }];
  });

  // **文字と、その後ろの色。**後ろは親をたどって、透けていない色に当たるまで重ねる。
  // 絵（background-image）や地図（.maplibregl-map）に当たったら、後ろの色は分からないので測らない
  // （地図の上の文字は縁取りで読ませている。色の組で判定できない）
  const rgba = (text) => {
    const m = text.match(/rgba?\\(([^)]+)\\)/);
    if (!m) return null;
    const p = m[1].split(/[ ,\\/]+/).filter(Boolean).map(Number);
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  };
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3]));
  // **地図の上の半透明の板（凡例・操作盤）は、下の地図の色で見え方が変わる。**
  // 地図の色は場所で違うので、白い地図と黒い地図の両方に重ねて測る（どちらでも読めること）。
  // 板が無く地図に直に乗った文字は、色の組で判定できないので測らない
  const behind = (el) => {
    const layers = [];
    let bases = [[255, 255, 255]];
    for (let at = el; at !== null; at = at.parentElement) {
      const style = getComputedStyle(at);
      if (style.backgroundImage !== 'none') return [];
      if (at.classList.contains('maplibregl-map')) {
        if (layers.length === 0) return [];
        bases = [[255, 255, 255], [0, 0, 0]];
        break;
      }
      const color = rgba(style.backgroundColor);
      if (color !== null && color[3] > 0) {
        layers.push(color);
        if (color[3] >= 1) {
          bases = [[255, 255, 255]];
          break;
        }
      }
    }
    return bases.map((base) => {
      let seen = base;
      for (const layer of [...layers].reverse()) seen = over(layer, seen);
      return seen;
    });
  };
  const seen = new Set();
  const texts = [...document.querySelectorAll('body *')].flatMap((el) => {
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent ?? '').join('').trim();
    if (own === '' || !shown(el)) return [];
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden') return [];
    // **押せない釦の文字は対象外**（WCAG 1.4.3 が「使えない部品」を外している。薄くして見せるのが普通）
    if (el.closest(':disabled, [aria-disabled="true"]') !== null) return [];
    // 親ごと薄くした文字は、その分だけ透けて見える
    let fade = 1;
    for (let at = el; at !== null; at = at.parentElement) fade *= Number(getComputedStyle(at).opacity);
    if (fade === 0) return [];
    const color = rgba(style.color);
    const fg = color === null ? null : [color[0], color[1], color[2], color[3] * fade];
    if (fg === null) return [];
    return behind(el).flatMap((bg) => {
      const sample = {
        label: own.slice(0, 24),
        fg,
        bg,
        size: parseFloat(style.fontSize),
        bold: Number(style.fontWeight) >= 700,
      };
      const key = JSON.stringify([sample.fg, sample.bg, sample.size, sample.bold]);
      if (seen.has(key)) return [];
      seen.add(key);
      return [sample];
    });
  });

  const focused = document.activeElement;
  const focusInPopup = focused !== null && focused.closest('.maplibregl-popup') !== null;

  // **焦点の枠。**キーボードで来たときと同じ当て方（focusVisible）で 1 つずつ焦点を当て、
  // outline の色と隣の色を読む。**ほかを測り終えてから当てる**（当てると開く部品がある）。
  // 隣の色は、枠が外側（offset が 0 以上）なら親の地、内側なら要素そのものの地。
  // 地図の絵（canvas）の上の枠は、後ろの色が分からないので測らない（behind が空を返す）
  const RING_LIMIT = 80;
  const ringSeen = new Set();
  const candidates = [...document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]')]
    .filter((el) => el.getAttribute('tabindex') !== '-1' && !el.closest(':disabled, [aria-disabled="true"], [inert]'))
    .filter((el) => getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden')
    .slice(0, RING_LIMIT);
  const rings = candidates.flatMap((el) => {
    el.focus({ preventScroll: true, focusVisible: true });
    if (document.activeElement !== el || !el.matches(':focus-visible') || !shown(el)) return [];
    const style = getComputedStyle(el);
    const color = rgba(style.outlineColor);
    if (color === null) return [];
    const inside = parseFloat(style.outlineOffset) < 0;
    const bg = behind(inside ? el : (el.parentElement ?? el));
    const ring = {
      label: (el.getAttribute('aria-label') ?? el.textContent ?? el.tagName).trim().slice(0, 24),
      style: style.outlineStyle,
      width: parseFloat(style.outlineWidth) || 0,
      color,
      bg,
      shadow: style.boxShadow !== 'none',
    };
    // 後ろの色が分からない所（地図の絵・写真）は、枠があるかだけを見る
    if (bg.length === 0 && ring.style !== 'none' && ring.width > 0) return [];
    const key = JSON.stringify([ring.style, ring.width, ring.color, ring.bg, ring.shadow]);
    if (ringSeen.has(key)) return [];
    ringSeen.add(key);
    return [ring];
  });
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  if (focused instanceof HTMLElement && focused !== document.body) focused.focus({ preventScroll: true });

  // **地図が、切り取る枠からはみ出していないか。**最初の overflow を切る祖先と左右を比べる
  const maps = [...document.querySelectorAll('.maplibregl-map')].filter(shown).map((el) => {
    const box = el.getBoundingClientRect();
    let frame = el.parentElement;
    while (frame !== null && !/hidden|clip/.test(getComputedStyle(frame).overflowX)) frame = frame.parentElement;
    if (frame === null) return { label: el.id || el.tagName.toLowerCase(), overflow: 0 };
    const edge = frame.getBoundingClientRect();
    const host = el.closest('[id]');
    return {
      label: host?.id || el.parentElement?.tagName.toLowerCase() || 'map',
      overflow: Math.max(0, box.right - edge.right, edge.left - box.left),
    };
  });

  return JSON.stringify({
    texts,
    rings,
    maps,
    pins,
    focusInPopup,
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    stage,
    taps,
    skipLink: skip !== null,
    skipTarget: to !== null && to !== '' && document.getElementById(to) !== null,
    headings: [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((el) => Number(el.tagName.slice(1))),
  });
})()`;

/**
 * 測った結果を読む。**壊れていたら `null`**（落とさない）。
 *
 * 頁の中で動かすものは、**こちらの想定どおりに返ってくるとは限らない**
 * （読み込み途中・例外・別の頁）。そのまま `checks` へ渡すと、
 * **数字でないものを比べて「合格」になる**のが一番まずい。
 */
export function readProbe(raw: unknown): Probe | null {
  if (typeof raw !== "string") return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null) return null;

  const value = parsed as Record<string, unknown>;
  const scrollWidth = numberOf(value["scrollWidth"]);
  const clientWidth = numberOf(value["clientWidth"]);
  if (scrollWidth === null || clientWidth === null) return null;

  return {
    scrollWidth,
    clientWidth,
    stage: readStage(value["stage"]),
    taps: readTaps(value["taps"]),
    skipLink: value["skipLink"] === true,
    skipTarget: value["skipTarget"] === true,
    headings: Array.isArray(value["headings"])
      ? value["headings"].filter((level): level is number => typeof level === "number")
      : [],
    pins: readPins(value["pins"]),
    focusInPopup: value["focusInPopup"] === true,
    texts: readTexts(value["texts"]),
    rings: readRings(value["rings"]),
    maps: Array.isArray(value["maps"])
      ? value["maps"].flatMap((item) => {
          const map = typeof item === "object" && item !== null ? (item as Record<string, unknown>) : {};
          const overflow = numberOf(map["overflow"]);
          return overflow === null ? [] : [{ label: typeof map["label"] === "string" ? map["label"] : "(名前なし)", overflow }];
        })
      : [],
  };
}

/** **色が読めない枠は数えない**（合格にもしない） */
function readRings(value: unknown): FocusRing[] {
  if (!Array.isArray(value)) return [];
  const rings: FocusRing[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    const ring = item as Record<string, unknown>;
    const color = colorOf(ring["color"], 4);
    const width = numberOf(ring["width"]);
    const bgs = Array.isArray(ring["bg"]) ? ring["bg"].map((bg) => colorOf(bg, 3)) : null;
    if (color === null || width === null || bgs === null || bgs.some((bg) => bg === null) || typeof ring["style"] !== "string") continue;
    rings.push({
      label: typeof ring["label"] === "string" ? ring["label"] : "(名前なし)",
      style: ring["style"],
      width,
      color: color as [number, number, number, number],
      bg: bgs as [number, number, number][],
      shadow: ring["shadow"] === true,
    });
  }
  return rings;
}

/** 色が 3 つ（後ろ）か 4 つ（文字・透け具合つき）の数で揃っているか */
function colorOf(value: unknown, length: 3 | 4): number[] | null {
  if (!Array.isArray(value) || value.length !== length) return null;
  return value.every((part) => typeof part === "number" && Number.isFinite(part)) ? (value as number[]) : null;
}

/** **色が読めない文字は数えない**（合格にもしない） */
function readTexts(value: unknown): TextSample[] {
  if (!Array.isArray(value)) return [];
  const texts: TextSample[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    const text = item as Record<string, unknown>;
    const fg = colorOf(text["fg"], 4);
    const bg = colorOf(text["bg"], 3);
    const size = numberOf(text["size"]);
    if (fg === null || bg === null || size === null) continue;
    texts.push({
      label: typeof text["label"] === "string" ? text["label"] : "(名前なし)",
      fg: fg as [number, number, number, number],
      bg: bg as [number, number, number],
      size,
      bold: text["bold"] === true,
    });
  }
  return texts;
}

/** **数字でない吹き出しは数えない**（合格にもしない。数えた数は cli.ts が出す） */
function readPins(value: unknown): PinReport[] {
  if (!Array.isArray(value)) return [];
  const pins: PinReport[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    const pin = item as Record<string, unknown>;
    const offsetX = numberOf(pin["offsetX"]);
    const gap = numberOf(pin["gap"]);
    const overflow = numberOf(pin["overflow"]);
    if (offsetX === null || gap === null || overflow === null) continue;
    pins.push({
      label: typeof pin["label"] === "string" ? pin["label"] : "(名前なし)",
      anchor: typeof pin["anchor"] === "string" ? pin["anchor"] : "",
      offsetX,
      gap,
      overflow,
    });
  }
  return pins;
}

function numberOf(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function readStage(value: unknown): Stage | null {
  if (typeof value !== "object" || value === null) return null;
  const stage = value as Record<string, unknown>;
  const top = numberOf(stage["top"]);
  const height = numberOf(stage["height"]);
  if (top === null || height === null) return null;
  // **知らない種類は見ない。**判定の基準が違うので、当てずっぽうで当てはめない
  if (stage["kind"] !== "map-area" && stage["kind"] !== "lp-stage") return null;
  return { kind: stage["kind"], top, height };
}

function readTaps(value: unknown): TapTarget[] {
  if (!Array.isArray(value)) return [];
  const taps: TapTarget[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    const tap = item as Record<string, unknown>;
    const width = numberOf(tap["width"]);
    const height = numberOf(tap["height"]);
    if (width === null || height === null) continue;
    taps.push({ label: typeof tap["label"] === "string" ? tap["label"] : "(名前なし)", width, height });
  }
  return taps;
}
