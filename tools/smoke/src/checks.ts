/**
 * 画面が壊れていないかの判定。**ここは純粋関数**（ブラウザも DOM も触らない）。
 *
 * ## なぜ要るのか
 *
 * **単体試験は「壊れていないこと」を示すが、「正しく見えること」は示さない。**
 * 2026-09-29 の 1 日で、415 個の試験が 1 つも落ちていないまま、
 * **人が見て初めて分かった不具合が 7 件**出た。
 *
 * | 何が起きたか | ここで止まるか |
 * |---|---|
 * | 頁の上を文字とリンクが 312px（画面の 35%）占めていた | 止まる（`map-top`） |
 * | 横へ流すメニューが格子の列を広げ、頁が 1343px になった | 止まる（`overflow`） |
 * | ナビの的が 31px しか無かった | 止まる（`tap`） |
 * | 地図へ飛ぶ手段がキーボードに無かった | 止まる（`skip`） |
 * | LP の地図が折り目の下に沈んでいた | 止まる（`map-fold`） |
 * | ピンが吹き出しの先から 5px 左にずれ、先がピンの頭に 10px めり込んでいた（2026-11-04） | 止まる（`pin`） |
 * | 名前と住所を 1 行に詰めた吹き出しが、携帯で地図の外へ伸びていた（2026-11-04） | 止まる（`pin`） |
 * | 開いた吹き出しがリンクへ焦点を奪い、入力欄の字が吸われた（2026-11-04） | 止まる（`focus`） |
 * | 文字と後ろの色が近く、読めない（WCAG AA・2026-12-18 から測る） | 止まる（`contrast`） |
 *
 * **絵の良し悪しは見ない。**「人が見なくても分かること」だけを機械にやらせる。
 * 配色や余白の可否は人の領域（`DESIGN.md`）。
 */

/** 指で押す的の下限（px）。目安は Apple 44pt / Material 48dp だが、**まず 36 を割らない** */
export const TAP_MIN = 36;

/**
 * 読み物の頁（`docs/`）の押す的の下限（px）。**WCAG 2.5.8（AA）の 24px。**
 * 頁の大半が文中・目次のリンクで、36px にすると行間が開いて文章として読めなくなる。
 * 地図の道具の頁は、指で地図と釦を行き来するので 36 のまま
 */
export const TAP_MIN_READING = 24;

/**
 * 地図が主役の頁で、**地図より前に使ってよい高さ**（画面に対する割合）。
 *
 * 実測（2026-09-29・1440x900 の `shops.html`）: 畳む前は 312px = 35% で、
 * 人から「文字が上に幅を利かせて、体験お邪魔」と言われた。畳んだ後は 153px = 17%。
 */
export const MAP_TOP_RATIO = 0.25;

/**
 * 読み物の頁（LP）で、**最初の画面に見えていてほしい地図の高さ**（画面に対する割合）。
 *
 * LP は題と導入文が先に来てよい（読み物なので）。ただし
 * **地図が折り目の下に丸ごと沈むのは別**。実測では PC 50% / 携帯 67% ある。
 */
export const LP_MAP_RATIO = 0.33;

/** 地図の入れ物の種類。**読み物と道具で、上に使ってよい高さが違う** */
export type StageKind = "map-area" | "lp-stage";

export interface Stage {
  readonly kind: StageKind;
  readonly top: number;
  readonly height: number;
}

export interface TapTarget {
  readonly label: string;
  readonly width: number;
  readonly height: number;
}

export interface PageReport {
  readonly url: string;
  readonly width: number;
  readonly height: number;
  /** 頁の中身の幅と、見えている幅。**食い違えば横へはみ出している** */
  readonly scrollWidth: number;
  readonly clientWidth: number;
  readonly stage: Stage | null;
  readonly taps: readonly TapTarget[];
  readonly skipLink: boolean;
  readonly skipTarget: boolean;
  /** 見出しの深さを、出てきた順に（`h1` なら 1） */
  readonly headings: readonly number[];
  readonly consoleErrors: readonly string[];
  /**
   * 頁を開いたあと、焦点が地図の吹き出しの中にあるか。
   * **頁を開いただけで焦点が飛ぶと、頁が送られ、打った字が吸われる**
   */
  readonly focusInPopup: boolean;
  /** 開いている吹き出し。**地図が出なかった頁では空**（タイルの無い CI など） */
  readonly pins: readonly PinReport[];
  /** 見えている文字と後ろの色。**同じ組み合わせは 1 つにまとめてある** */
  readonly texts: readonly TextSample[];
  /** キーボードで焦点を当てたときの枠。**同じ組み合わせは 1 つにまとめてある** */
  readonly rings: readonly FocusRing[];
  /** 地図 1 枚ずつの、切り取る枠（overflow: hidden の祖先）からはみ出した幅（px） */
  readonly maps: readonly MapFit[];
}

/**
 * 地図が、切り取る枠に収まっているか。
 *
 * **地図がはみ出すと、右上の釦と右下の帰属表示が枠の外で切れる。**
 * 頁の横はみ出しの検査では見つからない（枠が切っているので、頁は横に伸びない）。
 * 2026-12-22、はじめにの頁で、PC 幅の地図が枠より 197px 広く、拡大の釦と帰属表示が見えていなかった。
 */
export interface MapFit {
  readonly label: string;
  readonly overflow: number;
}

/** 端数として許すはみ出し（px）。拡大率の丸めで 1px は出る */
const MAP_OVERFLOW_SLACK = 1;

/**
 * キーボードで焦点を当てたときの枠 1 つ（`:focus-visible` の outline）と、その隣の色。
 *
 * **焦点の枠は文字ではないが、見えなければキーボードの人は今どこにいるか分からない。**
 * WCAG 1.4.11（文字以外の濃さ）で、隣の色と 3:1 が要る。
 */
export interface FocusRing {
  readonly label: string;
  /** `outline-style`。`auto` はブラウザ既定の 2 色の枠 */
  readonly style: string;
  /** `outline-width`（px） */
  readonly width: number;
  /** 枠の色（0〜255 の 3 つと透け具合） */
  readonly color: readonly [number, number, number, number];
  /** 枠の隣の色。地図の上の板では、白い地図と黒い地図の 2 通り */
  readonly bg: readonly (readonly [number, number, number])[];
  /** 枠の代わりに影（box-shadow）を出しているか。**影は色の組で測れない** */
  readonly shadow: boolean;
}

/** 焦点の枠と隣の色の比の下限（WCAG 1.4.11） */
export const RING_MIN = 3;

/** 焦点の枠が見えるか。**足りないものだけ返す** */
export function checkFocusRings(rings: readonly FocusRing[], at: string): Finding[] {
  const found: Finding[] = [];
  for (const ring of rings) {
    // ブラウザ既定の枠は、明るい色と暗い色の 2 重で描かれ、どの地でも見える
    if (ring.style === "auto") continue;
    if (ring.style === "none" || ring.width <= 0) {
      if (!ring.shadow) found.push({ rule: "focus-ring", detail: `${at}: 「${ring.label}」に焦点を当てても、枠が出ない` });
      continue;
    }
    const worst = Math.min(...ring.bg.map((bg) => contrastRatio(ring.color, bg)));
    if (worst < RING_MIN) {
      found.push({
        rule: "focus-ring",
        detail: `${at}: 「${ring.label}」の焦点の枠が ${worst.toFixed(2)}:1（${RING_MIN}:1 未満・rgb(${ring.color.slice(0, 3).map(Math.round).join(",")}) on ${ring.bg.map((bg) => `rgb(${bg.map(Math.round).join(",")})`).join(" / ")}）`,
      });
    }
  }
  return found;
}

/**
 * 最初から開いている吹き出し 1 つ（`<mmj-marker popup-open>`）。
 *
 * **単体試験では測れない。**CSS と MapLibre の置き方が重なって初めて決まる位置なので、
 * 関数の戻り値がすべて正しくても、画面ではずれる（実際にそうだった）。
 */
export interface PinReport {
  readonly label: string;
  /**
   * 吹き出しの付き方（MapLibre の `maplibregl-popup-anchor-*`）。
   * **地図の端では角へ付け替える**ので、真上（`bottom`）のときだけ揃いを見る
   */
  readonly anchor: string;
  /** 吹き出しの先の中心 − ピンの絵の中心（px）。**0 が正しい** */
  readonly offsetX: number;
  /** ピンの頭の上端 − 吹き出しの先の下端（px）。**負ならめり込んでいる** */
  readonly gap: number;
  /** 吹き出しの箱が地図の枠の外へ出ている量（px）。**0 が正しい** */
  readonly overflow: number;
}

/** ピンと吹き出しの中心のずれとして許す量（px）。**小数の丸めのぶんだけ** */
export const PIN_TOLERANCE = 1;

/**
 * 見えている文字 1 つと、その後ろの色。
 *
 * **後ろが絵や地図のものは来ない**（色の組で判定できないので、頁の中で外す）。
 */
export interface TextSample {
  readonly label: string;
  /** 文字の色（0〜255 の 3 つと、透け具合 0〜1） */
  readonly fg: readonly [number, number, number, number];
  /** 後ろの色（透けた層を重ねたあと） */
  readonly bg: readonly [number, number, number];
  /** 文字の大きさ（px） */
  readonly size: number;
  readonly bold: boolean;
}

/** WCAG AA の下限。**大きい文字**（24px 以上、太字なら 18.66px 以上）は 3、それ以外は 4.5 */
export const CONTRAST_MIN = 4.5;
export const CONTRAST_MIN_LARGE = 3;

/** 色の 1 成分（0〜255）を、光の量へ戻す（sRGB のガンマを外す） */
function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** 色 1 つの明るさ（WCAG 2.x の相対輝度） */
function luminance([r, g, b]: readonly number[]): number {
  return 0.2126 * channel(r!) + 0.7152 * channel(g!) + 0.0722 * channel(b!);
}

/** 文字と後ろの色の比（1〜21）。**透けた文字は、後ろに重ねてから比べる** */
export function contrastRatio(fg: readonly [number, number, number, number], bg: readonly [number, number, number]): number {
  const alpha = fg[3];
  const seen = [0, 1, 2].map((i) => fg[i]! * alpha + bg[i]! * (1 - alpha));
  const [light, dark] = [luminance(seen), luminance(bg)].sort((a, b) => b - a) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/** 文字が読める濃さか。**足りないものだけ返す** */
export function checkContrast(texts: readonly TextSample[], at: string): Finding[] {
  const found: Finding[] = [];
  for (const text of texts) {
    const large = text.size >= 24 || (text.bold && text.size >= 18.66);
    const min = large ? CONTRAST_MIN_LARGE : CONTRAST_MIN;
    const ratio = contrastRatio(text.fg, text.bg);
    if (ratio < min) {
      found.push({
        rule: "contrast",
        detail: `${at}: 「${text.label}」の文字が ${ratio.toFixed(2)}:1（${min}:1 未満・${Math.round(text.size)}px・rgb(${text.fg.slice(0, 3).map(Math.round).join(",")}) on rgb(${text.bg.map(Math.round).join(",")})）`,
      });
    }
  }
  return found;
}

export interface Finding {
  readonly rule: string;
  readonly detail: string;
}

/**
 * 1 枚の頁を見て、見つけたものを返す。**空なら合格。**
 *
 * **1 つ見つけて打ち切らない。**まとめて直したいので、全部返す。
 */
export function runChecks(page: PageReport): Finding[] {
  const found: Finding[] = [];
  const at = `${page.url} @${page.width}`;

  // **コンソールの error は、それ自体が不具合。**握り潰さない（§8）
  for (const message of page.consoleErrors) {
    found.push({ rule: "console", detail: `${at}: ${message}` });
  }

  // 横へはみ出すと、指で払うたびに頁が動く。1px は小数の丸めのぶん
  if (page.scrollWidth > page.clientWidth + 1) {
    found.push({
      rule: "overflow",
      detail: `${at}: 横へ ${page.scrollWidth - page.clientWidth}px はみ出している（中身 ${page.scrollWidth} / 画面 ${page.clientWidth}）`,
    });
  }

  found.push(...checkStage(page, at));

  const tapMin = page.url.startsWith("docs/") ? TAP_MIN_READING : TAP_MIN;
  for (const tap of page.taps) {
    if (tap.height < tapMin || tap.width < tapMin) {
      found.push({
        rule: "tap",
        detail: `${at}: 「${tap.label}」が ${Math.round(tap.width)}x${Math.round(tap.height)}（${tapMin}px 未満）`,
      });
    }
  }

  // **キーボードで来た人が、最初に地図へ行けること**
  if (!page.skipLink) found.push({ rule: "skip", detail: `${at}: 地図へ飛ぶリンクが無い` });
  else if (!page.skipTarget) found.push({ rule: "skip", detail: `${at}: 飛ぶ先の要素が無い` });

  found.push(...checkHeadings(page.headings, at));
  found.push(...checkPins(page.pins, at));
  found.push(...checkContrast(page.texts, at));
  found.push(...checkFocusRings(page.rings, at));
  for (const map of page.maps) {
    if (map.overflow > MAP_OVERFLOW_SLACK) {
      found.push({ rule: "map-clipped", detail: `${at}: 地図「${map.label}」が枠から ${Math.round(map.overflow)}px はみ出して切れている（釦や帰属表示が隠れる）` });
    }
  }
  if (page.focusInPopup) {
    found.push({ rule: "focus", detail: `${at}: 頁を開いただけで、焦点が地図の吹き出しへ移っている` });
  }

  return found;
}

/** 吹き出しが、ピンの真上に、地図の中に出ているか */
function checkPins(pins: readonly PinReport[], at: string): Finding[] {
  const found: Finding[] = [];
  for (const pin of pins) {
    const where = `${at}: 「${pin.label}」の吹き出し`;
    // 角に付いた吹き出しは、先がピンの斜め上に来るのが正しい。**真上のときだけ比べる**
    const above = pin.anchor === "bottom";
    if (above && Math.abs(pin.offsetX) > PIN_TOLERANCE) {
      found.push({ rule: "pin", detail: `${where}が、ピンから横へ ${pin.offsetX.toFixed(1)}px ずれている` });
    }
    if (above && pin.gap < 0) {
      found.push({ rule: "pin", detail: `${where}が、ピンの頭に ${(-pin.gap).toFixed(1)}px めり込んでいる` });
    }
    if (pin.overflow > PIN_TOLERANCE) {
      found.push({ rule: "pin", detail: `${where}が、地図の外へ ${Math.round(pin.overflow)}px はみ出している` });
    }
  }
  return found;
}

/**
 * 地図が最初の画面に出ているか。
 *
 * **入れ物が無い頁は見ない**（地図を持たない頁もあってよい）。
 */
function checkStage(page: PageReport, at: string): Finding[] {
  const stage = page.stage;
  if (stage === null) return [];

  // 折り目の下に丸ごと沈んでいる
  if (stage.top >= page.height) {
    return [
      {
        rule: "map-fold",
        detail: `${at}: 地図が最初の画面に無い（上端 ${Math.round(stage.top)}px / 画面 ${page.height}px）`,
      },
    ];
  }

  if (stage.kind === "map-area") {
    const ratio = stage.top / page.height;
    if (ratio > MAP_TOP_RATIO) {
      return [
        {
          rule: "map-top",
          detail: `${at}: 地図より前に ${Math.round(stage.top)}px（画面の ${Math.round(ratio * 100)}%）使っている。上限は ${Math.round(MAP_TOP_RATIO * 100)}%`,
        },
      ];
    }
    return [];
  }

  // 読み物の頁は、題と導入文が先でよい。**見えている高さで見る**
  const visible = Math.max(0, Math.min(page.height, stage.top + stage.height) - Math.max(0, stage.top));
  const ratio = visible / page.height;
  if (ratio < LP_MAP_RATIO) {
    return [
      {
        rule: "map-fold",
        detail: `${at}: 最初の画面に見えている地図が ${Math.round(ratio * 100)}% しかない。下限は ${Math.round(LP_MAP_RATIO * 100)}%`,
      },
    ];
  }
  return [];
}

/**
 * 見出しの並び。**`h1` は 1 つ、深さは飛ばさない。**
 *
 * 読み上げで頁の骨格をたどる人にとって、**飛んだ見出しは階層が壊れて見える**。
 */
function checkHeadings(headings: readonly number[], at: string): Finding[] {
  const found: Finding[] = [];
  const tops = headings.filter((level) => level === 1).length;
  if (tops !== 1) found.push({ rule: "heading", detail: `${at}: h1 が ${tops} 個（1 個にする）` });

  let previous = 0;
  for (const level of headings) {
    if (previous !== 0 && level > previous + 1) {
      found.push({ rule: "heading", detail: `${at}: h${previous} の次が h${level}（深さを飛ばしている）` });
    }
    previous = level;
  }
  return found;
}

/** 人が読む報告。**何枚見て、何が見つかったか**を出す */
export function report(pages: number, found: readonly Finding[]): string {
  if (found.length === 0) return `OK ${pages} 枚を見て、指摘はありません`;
  const lines = found.map((finding) => `  [${finding.rule}] ${finding.detail}`);
  return `NG ${pages} 枚を見て、${found.length} 件\n${lines.join("\n")}`;
}
