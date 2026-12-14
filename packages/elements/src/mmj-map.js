/**
 * `<mmj-map>` — HTML だけで地図を 1 枚出す。
 *
 * ```html
 * <mmj-map tiles="https://t.example.com/japan.pmtiles" style-url="/styles/modern-dark.json"
 *          center="135.5023,34.6937" zoom="12" hash>
 *   <mmj-marker lnglat="135.4959,34.7024" popup="梅田"></mmj-marker>
 * </mmj-map>
 * ```
 *
 * サイトのテーマカラーを当てるときは `accent`（1 色）か `palette-url`（役割ごと）。
 *
 * ```html
 * <mmj-map tiles="..." style-url="/styles/modern-light.json" accent="#0A5FFF"></mmj-map>
 * ```
 *
 * **素の MapLibre より薄くならないなら、この部品は要らない**（PRD §3）。
 * ここが引き受けているのは 6 つ。
 *   1. pmtiles プロトコルの登録
 *   2. スタイルの取得と `__TILES_URL__` の差し替え
 *   3. 帰属表示と CJK フォントの既定（忘れると ODbL 違反 / 字が出ない）
 *   4. **失敗したときに白い地図を出さず、理由を画面へ出す**
 *   5. 子要素（marker）への map と配色の受け渡し
 *   6. **導入者の色をスタイルへ当てる**（色はここで作らない・`palette.js`）
 *
 * maplibre-gl と pmtiles は、**読み込む側が `<script>` で入れる**（ゼロ構築の方針）。
 */
import {
  applyTilesUrl,
  buildLocateOptions,
  wantsFullscreen,
  buildMapOptions,
  hashOverridesPitch,
  parseLngLat,
  parsePitch,
  parseZoom,
  resolveStyleUrls,
} from "./attrs.js";
import { ensureControlContrast } from "./controls-dom.js";
import { popupColorsFrom } from "./popup-dom.js";
import { isSafeImage } from "./popup.js";
import { withStationIcon } from "./station.js";
import {
  EXTRUSION_ID,
  addExtrusion,
  buildExtrusionLayer,
  extrusionBeforeId,
  extrusionCamera,
} from "./extrude.js";
import { accentPalette, applyPalette, readDeclaredAccent, readTheme } from "./palette.js";
import { applyLanguage, readLanguage } from "./lang.js";
import { applyRailColors, readRailColors } from "./rail-colors.js";
import { asOfLabel, withAsOf } from "./provenance.js";
import {
  MISSING_COLORS,
  buildMissingLayers,
  coverageNotice,
  isMissingTile,
  missingTilesFeature,
  readArchive,
  readTileKey,
  shouldNotice,
} from "./coverage.js";

/**
 * 「いつの地図か」を読むのを諦めるまで（ミリ秒）。
 *
 * **地図より先に諦める。**時点の一行のために地図が出ないのは本末転倒。
 */
const ASOF_TIMEOUT_MS = 3000;

/** pmtiles プロトコルは 1 回だけ登録する（2 度目は MapLibre が投げる） */
let protocolRegistered = false;

/**
 * 地図が自分で入れた子（地図の入れ物・知らせ）に付ける印。
 *
 * **置き手の子（目印・まとまり）は DOM から外さず、見えなくするだけにする。**
 * 以前は地図を作るときに外していたが、React や Vue は自分が置いた子を自分で外す。
 * 外されていた子を外そうとして落ち、外した部品の層も地図に残った（0.15.0 で直した）。
 */
const OWN = "data-mmj-own";
const OWN_STYLE_ID = "mmj-map-style";

function ensureOwnStyle() {
  if (document.getElementById(OWN_STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = OWN_STYLE_ID;
  // 置き手の子は地図を描く材料で、画面には出さない（中身は部品が読む）
  style.textContent = `mmj-map > :not([${OWN}]) { display: none !important; }`;
  document.head.append(style);
}

/**
 * 書庫ごとの「取りに行って空だったタイル」（`"z/x/y"`）。
 *
 * **プロトコルの登録が 1 回きりなので、ここは module の持ち物になる。**
 * 1 ページに書庫違いの地図が並ぶ（`themes.html` は 6 枚）ため、**書庫で分ける**。
 * @type {Map<string, Set<string>>}
 */
const missingTiles = new Map();

/**
 * その書庫の記録を取り出す。無ければ作る。
 * @param {string} archive
 * @returns {Set<string>}
 */
function missingFor(archive) {
  const found = missingTiles.get(archive);
  if (found !== undefined) return found;
  /** @type {Set<string>} */
  const created = new Set();
  missingTiles.set(archive, created);
  return created;
}

/**
 * 駅の記号の SVG を、地図へ入れられる画像にする。
 *
 * **読めなければ `null`。**そのときは円のまま進む（地図を殺さない）。
 * 別オリジンの SVG には CORS が要る——画素を読み戻すため。
 *
 * @param {string} url
 * @param {number} ratio 画面の倍率
 * @returns {Promise<{ data: ImageData, ratio: number } | null>}
 */
async function loadStationImage(url, ratio) {
  const scale = Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
  // 地図の上での大きさ（px）。**円（直径 13〜17px）と釣り合う大きさ**
  const side = 18;
  const pixels = Math.round(side * scale);

  try {
    const image = await new Promise((resolve, reject) => {
      const element = new Image();
      // **画素を読み戻すので、許可が要る**
      element.crossOrigin = "anonymous";
      element.addEventListener("load", () => resolve(element), { once: true });
      element.addEventListener("error", () => reject(new Error(`読めません: ${url}`)), { once: true });
      element.src = url;
    });

    const canvas = document.createElement("canvas");
    canvas.width = pixels;
    canvas.height = pixels;
    const context = canvas.getContext("2d");
    if (context === null) return null;
    context.drawImage(image, 0, 0, pixels, pixels);
    return { data: context.getImageData(0, 0, pixels, pixels), ratio: scale };
  } catch {
    return null;
  }
}

export class MmjMap extends HTMLElement {
  /** @type {any} */
  map = null;

  /** `station-icon` で読んだ画像。**地図ができてから入れる** @type {{ data: ImageData, ratio: number } | null} */
  #stationImage = null;

  /**
   * 読み込んだスタイルから読んだ色。子要素がここから借りる。
   * **部品が色を持たないようにするため**（baseline §11）。
   * @type {ReturnType<typeof readTheme> | null}
   */
  theme = null;

  /**
   * 導入者が渡したテーマカラー（`accent` 属性、または palette の `highway`）。
   * **渡されていなければ null。**子要素はここが null のとき自分の既定を使う。
   * @type {string | null}
   */
  accent = null;

  /**
   * 取りに行って空だったタイル（`"z/x/y"`）。**この書庫に入っていない場所そのもの。**
   * 同じ書庫を使う地図とは記録を共有する。
   * @type {Set<string>}
   */
  missing = new Set();

  /**
   * 置き手が入れた子（`<mmj-poi>`・`<mmj-cluster>` など）。地図が自分で入れたものは除く。
   * **0.15.0 から子は DOM に残る**ので `getElementById` でも見つかる。前の版との互換のために残す。
   * @returns {Element[]}
   */
  get adopted() {
    return [...this.children].filter((child) => !child.hasAttribute(OWN));
  }

  /**
   * 何回目の描画か。**外されたり付け直されたりしたら、古い描画は途中でやめる。**
   * 地図ができる前に外して戻すと、描画が 2 本走り、地図の入れ物が 2 つ並んで目印が付かなかった
   * （React が並べ替えると起きる・2026-11-25 に確かめて見つけた）。
   */
  #generation = 0;

  connectedCallback() {
    ensureOwnStyle();
    const generation = ++this.#generation;
    this.#render(generation).catch((error) => {
      if (generation === this.#generation) this.#fail(error);
    });
  }

  disconnectedCallback() {
    this.#generation += 1;
    // **子が片付けてから地図を消す。**子の disconnectedCallback は親のあとに来る。
    // 先に消すと、子は消えた地図から層を外そうとして落ちる（子を DOM に残すようになって起きる順番）
    const map = this.map;
    this.map = null;
    if (map) queueMicrotask(() => map.remove());
  }

  /**
   * 置き手が入れた子を `id` で引く（`<mmj-marker draggable id="shop">` の `reset()` を呼ぶときなど）。
   * @param {string} id
   * @returns {Element | null}
   */
  getPart(id) {
    return this.adopted.find((part) => part.id === id) ?? null;
  }

  /**
   * **一覧から選ぶ口。**中の `<mmj-poi>`・`<mmj-cluster>` に id を渡し、
   * 持っている部品がその点まで寄って選ぶ。
   *
   * 地図の側にも置く理由: **部品は地図を作るときに DOM から外れる**ので、
   * あとから `getElementById` で部品を探しても見つからない（2026-11-19 に確かめ用の頁で踏んだ）。
   * 地図はいつでも `document.querySelector("mmj-map")` で見つかる。
   *
   * @param {string | number} id 部品の `card-id` / `id-key` の値
   * @returns {boolean} どれかの部品が選べたら `true`
   */
  select(id) {
    return this.adopted.some((part) => typeof (/** @type {any} */ (part).select) === "function" && /** @type {any} */ (part).select(id) === true);
  }

  /**
   * **`3d` は、走っている地図でも切り替えられる。**
   *
   * 以前は地図を作るときに 1 回読むだけで、**歩きながら立てたり寝かせたりが
   * できなかった**。知らない街では「その角のビルの形」が効くが、
   * **ずっと立っていると、上から道をたどるのが読みにくい**
   * （2026-09-29・知らない街を歩くときは 3D のほうが分かりやすい人もいる、
   * という指摘）。
   */
  static observedAttributes = ["3d"];

  /**
   * @param {string} name
   * @param {string | null} before
   * @param {string | null} after
   */
  attributeChangedCallback(name, before, after) {
    if (name !== "3d" || before === after) return;
    // 地図を作る前の指定は `#render` が拾う。**ここで二重に足さない**
    if (this.map === null) return;
    this.#sync3d();
  }

  /**
   * いまの `3d` に合わせて、押し出しレイヤを足す／外す。
   *
   * **同じものを二度足さない**（MapLibre は同じ id で投げる）。
   * スタイルがまだ読み終わっていなければ、読み終わってからやり直す。
   */
  #sync3d() {
    const map = this.map;
    if (map === null) return;
    if (!map.isStyleLoaded()) return void map.once("idle", () => this.#sync3d());

    const wants = this.hasAttribute("3d");
    if (wants === Boolean(map.getLayer(EXTRUSION_ID))) return;

    if (!wants) {
      map.removeLayer(EXTRUSION_ID);
      // **傾きは戻さない。**利用者が自分で決めた角度を奪わない
      return;
    }

    try {
      const layers = map.getStyle().layers;
      const buildings = layers.find((/** @type {any} */ layer) => layer?.id === "buildings");
      map.addLayer(
        buildExtrusionLayer(buildings),
        extrusionBeforeId(layers.map((/** @type {any} */ layer) => layer?.id)),
      );
    } catch (error) {
      // 握り潰さない（§8）。**ここで失敗しても地図は生きている**
      return void console.error("[mmj-map] 建物を立てられませんでした", error);
    }

    // **押し出しは、寄って・傾けて初めて見える。**足りないまま入れると、
    // 押しても画面が変わらず、壊れているように見える（理由は `extrusionCamera`）。
    // **下げない**——すでに寄っている／傾けている人からは、その値を奪わない
    const camera = extrusionCamera({ zoom: map.getZoom(), pitch: map.getPitch() });
    if (camera !== null) map.easeTo({ ...camera, duration: 400 });
  }

  /**
   * タイルから「いつの地図か」を読む。**読めなくても地図は出す。**
   *
   * **待たされ続けない。**メタデータは小さな Range 1 回だが、
   * 配信が遅いときに地図そのものが出ないほうが困るので、打ち切る。
   *
   * @param {any} pmtiles 読み込み側が入れた pmtiles
   * @param {string} tilesUrl
   * @returns {Promise<string | null>}
   */
  async #readAsOf(pmtiles, tilesUrl) {
    try {
      const archive = new pmtiles.PMTiles(tilesUrl);
      const metadata = await Promise.race([
        archive.getMetadata(),
        new Promise((resolve) => setTimeout(() => resolve(null), ASOF_TIMEOUT_MS)),
      ]);
      return asOfLabel(/** @type {any} */ (metadata), readLanguage(this.getAttribute("lang")));
    } catch (error) {
      // 握り潰さない（§8）。**消えるのは時点の一行だけ**で、地図は出る
      console.error("[mmj-map] 地図の時点を読めませんでした（帰属表示に出ません）", error);
      return null;
    }
  }

  /** @param {number} generation */
  async #render(generation) {
    const stale = () => generation !== this.#generation;
    const maplibregl = /** @type {any} */ (window).maplibregl;
    const pmtiles = /** @type {any} */ (window).pmtiles;
    if (!maplibregl || !pmtiles) {
      throw new Error("maplibre-gl と pmtiles を先に読み込んでください（<script> で入れます）");
    }

    const tilesUrl = this.getAttribute("tiles");
    const styleUrl = this.getAttribute("style-url");
    if (!tilesUrl || !styleUrl) {
      throw new Error("tiles と style-url の両方が要ります（配信先が無い地図は白くなります）");
    }

    if (!protocolRegistered) {
      const fetchTile = new pmtiles.Protocol().tile;
      // **空で返ってきたタイルを覚える。**pmtiles は無いタイルに `{data: null}` を返す
      // （配信中の実体で確認・`coverage.js` の頭に理由）。
      // **ヘッダの bounds は当てにならない**ので、取りに行った結果で範囲を知る。
      maplibregl.addProtocol("pmtiles", async (/** @type {any} */ params, /** @type {any} */ signal) => {
        const result = await fetchTile(params, signal);
        if (isMissingTile(result?.data)) {
          const archive = readArchive(params?.url);
          const key = readTileKey(params?.url);
          if (archive !== null && key !== null) missingFor(archive).add(`${key.z}/${key.x}/${key.y}`);
        }
        return result;
      });
      protocolRegistered = true;
    }

    const response = await fetch(styleUrl);
    if (!response.ok) throw new Error(`スタイルを取得できません: ${styleUrl} -> HTTP ${response.status}`);

    const applied = applyTilesUrl(await response.text(), tilesUrl);
    if (stale()) return;
    if (applied.replaced === 0) {
      // 黙って進めると、配信先を指していない地図が白く出る
      throw new Error(`スタイルに __TILES_URL__ がありません: ${styleUrl}`);
    }

    const container = document.createElement("div");
    container.setAttribute(OWN, "");
    container.style.cssText = "position:absolute;inset:0;";
    if (getComputedStyle(this).position === "static") this.style.position = "relative";
    this.style.display = "block";
    // **置き手の子は外さない**（`OWN` の頭に理由）。前に描いた地図の入れ物と知らせだけを片付ける
    for (const own of this.querySelectorAll(`:scope > [${OWN}]`)) own.remove();
    this.prepend(container);

    // `3d` を付けると建物を押し出す。**タイルは同じもの**で、足すデータも取得も無い
    // （実測: 梅田 z16 で 17 リクエスト / 735,015 バイト。2D と 1 バイトも変わらない）。
    // 手書きスタイルは書き換えず、読み込んだ後のオブジェクトへ 1 枚足すだけ。
    const wants3d = this.hasAttribute("3d");
    // **`glyphs` は、スタイルの位置から解く。**MapLibre は頁の位置で解いてしまい、
    // `/mmj-map/styles/x.json` の `../glyphs/` が `/glyphs/` になって 404 だった
    // （2026-09-27・本番でだけ壊れた。手元は開発サーバーが root にも配っていて通った）。
    const resolved = resolveStyleUrls(JSON.parse(applied.text), new URL(styleUrl, location.href).href);
    // **この地図がいつのものかを、地図の中に出す。**
    // 配った `.pmtiles` は凍った成果物で、置き換えるまで古びていく。
    // **画面に何も出ないと、8 か月前の地図を配り続けても誰も気づけない。**
    // 上流（planetiler）が入れた時刻がタイルの中にあるので、それを読む。
    const style = withAsOf(this.#railcolor(this.#relabel(await this.#recolor(resolved))), await this.#readAsOf(pmtiles, tilesUrl));

    // 子要素（目印・まとまり・自前 POI・ポップアップ）が借りる色。
    // **部品が色を持たないようにするため**、読み込んだスタイルから読む。
    // `map` を入れる前に用意する（子は `map` が入った瞬間に付きに来る）。
    this.theme = readTheme(style);
    // 生成されたスタイルは自分の指し値を持っている。**属性が無いときはそこから拾う**
    // （手書きの 6 枚には無いので null のまま＝子要素は自分の既定を使う）
    this.accent ??= readDeclaredAccent(style);

    // 駅の印を、置く側の SVG に差し替える（**書いた地図だけ**）。
    //
    // **既定はスタイルの中の円で、そこは触らない。**スタイルを MapLibre へ
    // そのまま渡している人にも駅が出る必要がある（Issue #3 の報告者がその使い方）。
    // スプライトは使えない——MapLibre は `sprite` の相対 URL を認めず、
    // 絶対 URL を焼くと**自前配信なのにこちらのドメインに依存する**（D-001）。
    const stationStyle = await this.#withStationIcon(style);
    // 待っている間に外された（または付け直された）。**入れ物ごと片付けて、新しい描画に任せる**
    if (stale()) return void container.remove();

    this.map = new maplibregl.Map(
      buildMapOptions({
        container,
        style: wants3d ? addExtrusion(stationStyle) : stationStyle,
        center: parseLngLat(this.getAttribute("center")) ?? [135.5023, 34.6937],
        zoom: parseZoom(this.getAttribute("zoom"), 12),
        hash: this.hasAttribute("hash"),
        // 押し出しは傾けて初めて見える。`3d` なのに真上から見た絵にならないよう、
        // pitch の指定が無いときだけ既定で倒す。**角度は仮置き**（DESIGN.md に規定が無い）
        pitch: parsePitch(this.getAttribute("pitch"), wants3d ? 45 : 0),
        // 1 ページに何枚も置くときに付ける。**指でページを送れなくなるのを防ぐ**
        cooperative: this.hasAttribute("cooperative"),
        // 漢字かなは閲覧側のフォントで描く。**既定は日本語向け**なので、
        // 中国語や韓国語の地図では置く側が差し替える（同じ符号でも字体が違う）
        ideographFonts: this.getAttribute("ideograph-fonts") ?? undefined,
      }),
    );

    // 読んだ記号を地図へ入れる。**層は既に style に入っている**ので、
    // 入れるのが遅れると「画像が無い」と警告が出る。スタイルが載った直後に入れる。
    if (this.#stationImage !== null) {
      const put = () => {
        if (this.#stationImage === null || this.map === null) return;
        if (this.map.hasImage(MmjMap.#STATION_IMAGE)) return;
        this.map.addImage(MmjMap.#STATION_IMAGE, this.#stationImage.data, {
          pixelRatio: this.#stationImage.ratio,
        });
      };
      if (this.map.isStyleLoaded()) put();
      else this.map.once("styledata", put);
    }

    // **`hash` は pitch を奪う。**MapLibre の hash は `#zoom/lat/lng/bearing/pitch` で、
    // 3 要素しか書かれていない URL を開くと bearing と pitch が 0 に戻る。
    // その結果、**3D のページを URL で渡すと渡された側では建物が平らになる**
    // （実測・2026-09-20）。hash が pitch を持っていないときだけ当て直す。
    // **持っているときは触らない。**利用者が URL で指定した角度を奪わないため。
    const pitch = parsePitch(this.getAttribute("pitch"), wants3d ? 45 : 0);
    if (pitch > 0 && this.hasAttribute("hash") && !hashOverridesPitch(location.hash)) {
      this.map.setPitch(pitch);
    }

    // **入っていないタイルの場所を、入っていないと見せる。**
    // 1 つの `.pmtiles` は地球の一部しか持たないので、縁は例外ではなく通常の状態。
    // それまでは外へ出ると地の色だけが残り、**壊れたのと見分けがつかなかった**。
    // `no-coverage` で止められる（惑星ビルドを直接配っている人には要らない）。
    if (!this.hasAttribute("no-coverage")) {
      try {
        this.#showMissing(tilesUrl);
      } catch (error) {
        // ここが失敗しても地図は出る。**握り潰さず、地図は殺さない**（§8）
        console.error("[mmj-map] 欠けたタイルの表示を用意できませんでした", error);
      }
    }

    this.map.addControl(new maplibregl.NavigationControl(), "top-right");
    this.map.addControl(new maplibregl.ScaleControl({ unit: "metric" }));

    // **`locate` を付けたときだけ現在地を出す。**勝手に位置情報を要求しない。
    // **GPS は通信が無くても動く**ので、タイルが手元にあれば
    // 停電でも輻輳でも現在地つきで動ける。**欠けていたのは地図のほうだった。**
    const locate = buildLocateOptions(this.getAttribute("locate"));
    if (locate !== null) {
      this.map.addControl(new maplibregl.GeolocateControl(locate), "top-right");
    }

    // **`fullscreen` を付けたときだけ全画面ボタンを出す。**
    // 頁の一部に置かれた地図は周りの文字より小さいことが多く、
    // **広げる手段が無いと、指で動かすたびに周りの文字が邪魔をする**
    // （2026-09-29・人の言葉「まっぷって、ぜんがめんでみたりするとおもうんで」）。
    if (wantsFullscreen(this.getAttribute("fullscreen"))) {
      this.map.addControl(new maplibregl.FullscreenControl(), "top-right");
    }

    // **帰属表示と縮尺も、白い箱のまま暗い地図に乗っていた。**
    // 吹き出しは D-019 で直したが、この 2 つは残っていて、暗い地図の隅に
    // 紙が 2 枚浮いて見えた（2026-09-25・人が指摘）。
    // **消さない・薄くしない。**`© OpenStreetMap contributors` は ODbL の条件で、
    // ここでやるのは「読める形で地図に馴染ませる」ところまで。
    // 色は吹き出しと同じ 3 つを借りる（`background` は地色ではなく surface）。
    container.classList.add(ensureControlContrast(popupColorsFrom(this)));
    // 握り潰さない（§8）。グリフが 1 範囲でも 404 になると地図全体が白くなる
    this.map.on("error", (/** @type {any} */ event) => console.error("[mmj-map]", event?.error ?? event));

    this.dispatchEvent(new CustomEvent("mmj-ready", { detail: { map: this.map } }));
  }

  /** 地図へ入れる画像の名前。**衝突しないよう接頭辞を付ける** */
  static #STATION_IMAGE = "mmj-station";

  /**
   * `station-icon` が書かれていたら、その SVG を地図の画像にして層を足す。
   *
   * **読めなければ、円のまま進む。**記号が出ないのは惜しいが、
   * 地図そのものが出ないよりずっとよい（§8 の握り潰しではなく、既定へ戻す）。
   *
   * @param {any} style
   * @returns {Promise<any>}
   */
  async #withStationIcon(style) {
    const url = this.getAttribute("station-icon");
    if (url === null || url.trim() === "") return style;
    // **URL を信用しない**（`javascript:` などを弾く。popup.js と同じ判定）
    if (!isSafeImage(url)) {
      console.warn(`[mmj-map] station-icon が読めない形です: ${url}`);
      return style;
    }

    const size = Number.parseFloat(this.getAttribute("station-icon-size") ?? "");
    const image = await loadStationImage(url, window.devicePixelRatio || 1);
    if (image === null) {
      console.warn(`[mmj-map] station-icon を読めませんでした: ${url}`);
      return style;
    }

    this.#stationImage = image;
    return withStationIcon(style, MmjMap.#STATION_IMAGE, Number.isFinite(size) && size > 0 ? size : 1);
  }

  /**
   * サイトのテーマカラーをスタイルへ当てる。**色はここで作らない。**
   *
   *   <mmj-map accent="#0A5FFF">             1 色だけ渡す（高速道路・駅・点に当たる）
   *   <mmj-map palette-url="./brand.json">   役割ごとに全部指定する
   *
   * 両方あるときは `palette-url` が勝つ（細かく書いたほうを優先する）。
   * **1 つも当たらなかったら投げる。**渡した色が効いていない地図を黙って出すと、
   * 「指定したのに変わらない」という気づきにくい壊れ方になる。
   *
   * @param {any} style
   * @returns {Promise<any>} 当てたあとのスタイル（**元は書き換えない**）
   */
  async #recolor(style) {
    const attribute = this.getAttribute("accent");
    const paletteUrl = this.getAttribute("palette-url");
    if (!attribute && !paletteUrl) return style;

    let colors = attribute ? accentPalette(attribute) : {};
    if (paletteUrl) {
      const response = await fetch(paletteUrl);
      if (!response.ok) {
        throw new Error(`配色を取得できません: ${paletteUrl} -> HTTP ${response.status}`);
      }
      colors = { ...colors, ...(await response.json()) };
    }

    // **渡された色だけを覚える。**スタイルが元から持っている高速道路の色を
    // ここへ入れると、**テーマカラーを渡していない地図の目印まで灰色になる**
    // （modern-dark の highway は `#4E5863`。実際に梅田の目印が灰色になった）。
    this.accent = attribute ?? colors["highway"] ?? null;

    const result = applyPalette(style, colors);
    if (result.applied === 0) {
      throw new Error(
        `渡した色がどのレイヤにも当たりませんでした（役割: ${Object.keys(colors).join(", ")}）。` +
          "スタイルのレイヤ id が MMJ の 6 枚と違う可能性があります",
      );
    }
    return result.style;
  }

  /**
   * ラベルを出す言語を決める。**地域ごとにスタイルを増やさない**（`lang.js` の頭に理由）。
   *
   *   <mmj-map lang="zh-Hant">
   *
   * **当たらなかったら投げる。**言語を指定したのに日本語のままの地図を黙って出すと、
   * 「指定したのに変わらない」という気づきにくい壊れ方になる。
   *
   * @param {any} style
   * @returns {any}
   */
  #relabel(style) {
    const lang = readLanguage(this.getAttribute("lang"));
    if (lang === null) return style;

    const result = applyLanguage(style, lang);
    if (result.applied === 0) {
      throw new Error(`lang="${lang}" がどのラベルにも当たりませんでした（text-field に name:… がありません）`);
    }
    return result.style;
  }

  /**
   * 鉄道の線を、事業者が決めた路線色で描く（`rail-colors.js` の頭に理由）。
   *
   *   <mmj-map rail-colors>
   *
   * **配色の差し替えのあとに当てる。**表に無い線は、差し替えた配色の色のまま残すため。
   * **当たらなかったら投げる。**属性を付けたのに灰色の線を黙って出さない。
   *
   * @param {any} style
   * @returns {any}
   */
  #railcolor(style) {
    if (!readRailColors(this.getAttribute("rail-colors"))) return style;

    const result = applyRailColors(style);
    if (result.applied === 0) {
      throw new Error("rail-colors を当てる鉄道のレイヤ（id: rail）がスタイルにありません");
    }
    return result.style;
  }

  /**
   * **取りに行って空だったタイルの場所を塗り、外へ出たら一行を出す。**
   *
   * 見せ方は 2 つで、役割が違う:
   *
   *   1. **面**（常時）— どこに何も無いかが、そのまま見える
   *   2. **一行**（何も描けていないときだけ）— 「壊れた」ではないと言葉で言う
   *
   * **宣言された範囲を使わない**理由は `coverage.js` の頭に書いてある。
   * 記録は書庫ごとに module 側が持つので、**同じ書庫の地図とは共有される**
   * （1 枚が端まで動かして覚えたことが、隣の地図でも効く）。
   *
   * @param {string} tilesUrl
   */
  #showMissing(tilesUrl) {
    if (this.map === null) return;
    this.missing = missingFor(tilesUrl);

    const built = buildMissingLayers(this.theme ?? undefined);

    const draw = () => {
      if (this.map === null || !this.map.isStyleLoaded()) return;
      if (this.map.getSource(built.sourceId)) return;
      this.map.addSource(built.sourceId, { type: "geojson", data: missingTilesFeature(this.missing) });
      for (const layer of built.layers) this.map.addLayer(layer);
    };
    // **`once("load")` だけでは取りこぼす。**`load` が先に済んでいると二度と発火しない
    // （実測 2026-09-24: 層が 1 枚も入らなかった）。`styledata` は両方を拾える。
    draw();
    this.map.on("styledata", draw);

    const notice = this.#missingNoticeElement();
    // 描いた時点の件数。**`missing` は足されるだけ**なので、件数が同じなら中身も同じ
    let drawnSize = -1;
    const update = () => {
      if (this.map === null) return;
      // **ここでも足しに行く。**`styledata` は `isStyleLoaded()` が true になる直前に
      // 出きってしまうことがあり、それだけに頼ると層が 1 枚も入らない
      // （実測 2026-09-24: `hasSrc:false` のまま地図だけ出ていた）。
      draw();
      // **変わったときだけ入れ直す。**毎回 `setData` すると source が読み直しになり、
      // また `idle` が来て、の輪になる（実測 2026-12-14: 範囲の外で `idle` が毎秒 120 回、
      // `isStyleLoaded()` がずっと false のままで、あとから足した部品が出なかった。Issue #12）
      const source = this.map.getSource(built.sourceId);
      if (source && this.missing.size !== drawnSize) {
        drawnSize = this.missing.size;
        source.setData(missingTilesFeature(this.missing));
      }
      // **自分が足した層は数に入れない。**入れると「描けている」と判定され、
      // 何も無い画面で一行が出なくなる。
      const rendered = this.map
        .queryRenderedFeatures()
        .filter((/** @type {any} */ f) => !String(f.layer?.id ?? "").startsWith("mmj-")).length;
      notice.hidden = !shouldNotice({ rendered, missing: this.missing.size });
    };
    // `idle` はタイルが落ち着いてから来る。**`moveend` だと取得が終わる前に判定する**
    this.map.on("idle", update);
  }

  /**
   * 「入っていない範囲です」の一行。**`textContent` だけで組む**（`popup-dom.js` と同じ方針）。
   * 色は読み込んだスタイルから借りる。**部品が色を持たない。**
   * @returns {HTMLElement}
   */
  #missingNoticeElement() {
    const theme = this.theme;
    const box = document.createElement("div");
    box.setAttribute("role", "status");
    box.hidden = true;
    box.style.cssText =
      "position:absolute;left:50%;top:1rem;transform:translateX(-50%);z-index:2;" +
      "max-width:min(28rem,calc(100% - 2rem));padding:0.5rem 0.85rem;border-radius:999px;" +
      `background:${theme?.surface ?? MISSING_COLORS.surface};color:${theme?.text ?? MISSING_COLORS.text};` +
      `border:1px solid ${theme?.border ?? MISSING_COLORS.border};` +
      "font:13px/1.5 system-ui,-apple-system,'Segoe UI','Hiragino Sans','Noto Sans JP',sans-serif;" +
      "text-align:center;pointer-events:none;";
    box.textContent = coverageNotice();
    box.setAttribute(OWN, "");
    this.append(box);
    return box;
  }

  /** @param {unknown} error */
  #fail(error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[mmj-map]", error);
    // **白い地図を出さない。**無いものを、あるように見せない
    const box = document.createElement("div");
    box.setAttribute("role", "alert");
    box.style.cssText = "padding:1rem;background:#2a1d1d;color:#f3d6d6;font:14px/1.7 system-ui;";
    box.textContent = `地図を出せません: ${message}`;
    box.setAttribute(OWN, "");
    // 置き手の子は外さない（React が自分で外しに来る）。前の地図と知らせだけ片付けて、理由を出す
    for (const own of this.querySelectorAll(`:scope > [${OWN}]`)) own.remove();
    this.prepend(box);
    this.dispatchEvent(new CustomEvent("mmj-error", { detail: { message } }));
  }
}
