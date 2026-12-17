/**
 * `<mmj-poi>` — 利用者が持ち込む POI を、ベース地図の上に重ねる。
 *
 * ```html
 * <mmj-map tiles="..." style-url="...">
 *   <mmj-poi src="/data/our-poi.geojson" label-key="shop_name" min-zoom="15"></mmj-poi>
 * </mmj-map>
 * ```
 *
 * **ベース地図には触らない。**別 source を上に重ねるだけ（D-001・データを持たない）。
 * まとめたいときは `<mmj-cluster>`。こちらは 1 点ずつ名前を出す用途。
 *
 * 押したら `mmj-poi-click` が飛ぶ。**何を出すかは使う側が決める**（PRD §3・厚くしない）。
 *
 * **導入先の一覧と繋ぐ**（`card-id` があるとき）: 地図を動かし終えるたびに、見えている
 * 範囲の点の id を `mmj-visible` で渡す。外から `select(id)` を呼ぶと、その点まで寄って
 * カードを開く。一覧を MMJ に作らせるなら `list`（こちらは最初から繋がっている）。
 */
import { buildPopupOptions } from "./attrs.js";
import {
  buildLinks,
  buildReviews,
  buildTabs,
  indexOfShop,
  initialCardState,
  liveUrl,
  mapCardFields,
  nearestByPoint,
  needsChrome,
  panDelta,
  parseLinks,
  parseHours,
  parseLive,
  parseTabs,
  readLiveText,
  readShopParam,
  stepIndex,
  todayKey,
  visibleArea,
  writeShopParam,
} from "./card.js";
import { mountCard } from "./card-dom.js";
import { parseIcons } from "./icons.js";
import { listEntries, parseRankOrder, sortByRank } from "./list.js";
import { ensureListContrast, mountList } from "./list-dom.js";
import { pickEntries } from "./pick.js";
import { PICK_CORNER, mountPicker } from "./pick-dom.js";
import { PIN_PHOTO, firstImageUrl, parsePinColors, pinImageParts, pinPath } from "./pin.js";
import { POI_DEFAULTS, buildPoiSpec } from "./poi.js";
import { buildCardContent, isSafeLink } from "./popup.js";
import { isRichField, parseRichFields } from "./rich.js";
import { buildSearchIndex, parseSearchKeys } from "./search.js";
import { ensureSearchContrast, mountSearch } from "./search-dom.js";
import {
  ensureCardContrast,
  ensurePopupContrast,
  popupColorsFrom,
  renderHours,
  renderReviews,
  renderTabbed,
  renderTimetable,
} from "./popup-dom.js";
import { buildTimetable, nextDepartures } from "./timetable.js";
import { parseCount } from "./cluster.js";
import { addImageResolver } from "./image-resolver.js";
import { focusZoom, sameIds, visibleIds } from "./sync.js";
import { whenStyleReady } from "./style-ready.js";

/**
 * カードの幅。**狭い画面でははみ出さないように、画面の幅でも抑える。**
 * MapLibre の既定（240px）ではタブが 2 段に折れる。
 */
const CARD_WIDTH = "min(20rem, 86vw)";

/**
 * 押した点を「見えている」と見なす余白（px）。
 * 点の見た目（直径 13px）より少し広く取る。
 */
const MARK_HALF = 18;

/**
 * 住所検索で飛んだときの寄せ方。**いまより引かない。**
 * 街区まで見える倍率にするが、すでに寄っている人を遠くへ戻さない。
 */
const GEOCODE_ZOOM = 15;

/** 同じページに複数置ける。source 名が衝突すると後勝ちで消えるため、番号で分ける */
let serial = 0;

export class MmjPoi extends HTMLElement {
  /** 地図とスタイルを待っているあいだの、待ちを外す口 @type {(() => void) | null} */
  stopWaiting = null;

  /** @type {any} */
  map = null;
  /** @type {ReturnType<typeof buildPoiSpec> | null} */
  spec = null;

  /** ピンの写真を作る受け口を外す手。**外れるときに外す**（地図は生き続ける） */
  /** @type {(() => void) | null} */
  pinCleanup = null;

  /** 分類の絵の URL。**絵は切らない**ので、写真と見分けるために持つ @type {Set<string>} */
  iconUrls = new Set();

  /** 地図へ入れたピンの画像 id。**古い順**に捨てる（上限 `PIN_CAP`） */
  /** @type {string[]} */
  pinIds = [];

  /**
   * 読み込み中の id と、その約束。**同じ写真を何度も作らない。**
   *
   * **同時に何度も聞かれる**（描き直しのたび・タイルごと）。2 本目に
   * 「引き受けない」と返すと、MapLibre が**まだ無い**と判断して警告を出す
   * （実測で 2 件出た）。**同じ約束を待たせれば、どちらも引き受けたことになる。**
   * @type {Map<string, Promise<boolean>>}
   */
  pinLoading = new Map();

  /** 開いているカード。**開き直すたびに片付ける**（重ねて開かない） */
  /** @type {any} */
  card = null;

  /** @type {any} */
  popup = null;

  /**
   * 点の一覧。**`card-id` が指定されたときだけ読む。**
   *
   * 隣の店へ送るにも、URL から復元するにも、**順番の付いた一覧**が要る。
   * `map.querySourceFeatures` は**画面に出ているぶんしか返さず、順番も保証されない**ので、
   * 元の GeoJSON をそのまま読む。**同じ URL なのでブラウザの控えが効く**
   * （地図がすでに取っている）。
   * @type {any[]}
   */
  features = [];

  /** いま開いている点の位置。開いていなければ -1 */
  index = -1;

  /** いま開いている点の座標。**地図を送って収めるのに要る** @type {[number, number]} */
  where = [0, 0];

  /**
   * いま開いている点の名前。**面が出ている間、点の上の小さな吹き出しに出す。**
   *
   * **`title` という名前にしない。**`HTMLElement.title` は要素の吹き出し（tooltip）で、
   * 上書きすると `<mmj-poi>` に触れただけでブラウザの吹き出しが出る。
   */
  openTitle = "";

  /** いま「ここ」の印が立っている点の id。**降ろすのに要る** @type {string | null} */
  picked = null;

  /** 繋いだ一覧。`list` 属性が無ければ null @type {any} */
  list = null;

  /** キーボードで点を選ぶ一覧（地図の操作盤）。`list` があれば作らない @type {any} */
  picker = null;

  /** 繋いだ検索窓。`search` 属性が無ければ null @type {ReturnType<typeof mountSearch> | null} */
  searchBox = null;

  /** @type {((query: string) => unknown) | null} */
  #geocode = null;

  /**
   * 置き手がつなぐ住所検索。**MMJ は持たない**（PRD §2・D-033）。
   * 名前で当たらなかった問いだけを渡し、`[経度, 緯度]` を受け取る。
   *
   * **ふつうの欄にしない。**部品を読み込む前に付けた値を、欄の初期値（null）が
   * 上書きして消す（実測・2026-10-23、つないだのに一度も呼ばれなかった）。
   * 読み込む前の値は `connectedCallback` で拾い直す。
   */
  get geocode() {
    return this.#geocode;
  }

  set geocode(value) {
    this.#geocode = typeof value === "function" ? value : null;
  }

  /**
   * 開いた回数。**取りに行った結果が遅れて返ったとき、古いものを捨てるため。**
   * 送って回っている間に前の応答が返ると、**別の店の情報が今の店の顔で出る**。
   */
  opened = 0;

  /**
   * 親の `<mmj-map>`。**connectedCallback で捕まえておく。**
   * 0.14.0 までは、親が描画時に子を DOM から外したので、
   * **あとから `closest` を呼ぶと null になった**（配色を借り損ねていた）。
   * @type {any}
   */
  owner = null;

  /** 最後に知らせた、見えている点の id（同じなら知らせ直さない） @type {string[] | null} */
  lastVisible = null;

  /** @type {(() => void) | null} */
  moveCleanup = null;

  connectedCallback() {
    // **読み込む前に付けられた値を拾い直す。**要素そのものに付いた値が、
    // 上の get/set を隠している（カスタム要素の「格上げ前の値」）
    if (Object.prototype.hasOwnProperty.call(this, "geocode")) {
      const early = /** @type {any} */ (this).geocode;
      delete (/** @type {any} */ (this).geocode);
      this.geocode = early;
    }

    const parent = this.closest("mmj-map");
    if (!parent) return void console.error("[mmj-poi] <mmj-map> の中に置いてください");
    this.owner = parent;

    const map = /** @type {any} */ (parent).map;
    if (map) return void this.#attach(map);
    // **外されたら待つのをやめる。**待ちを残すと、外して戻したときに 2 回付く
    const onReady = (/** @type {any} */ event) => this.#attach(event.detail.map);
    parent.addEventListener("mmj-ready", onReady, { once: true });
    this.stopWaiting = () => parent.removeEventListener("mmj-ready", onReady);
  }

  disconnectedCallback() {
    this.stopWaiting?.();
    this.stopWaiting = null;
    this.moveCleanup?.();
    this.moveCleanup = null;
    this.lastVisible = null;
    this.list?.destroy();
    this.list = null;
    if (this.map && this.picker) this.map.removeControl(this.picker);
    this.picker = null;
    this.searchBox?.destroy();
    this.searchBox = null;
    if (this.map && this.pinCleanup) {
      this.pinCleanup();
      this.pinCleanup = null;
      // **置いていった画像を片付ける。**残すと、次に同じ地図へ置いたとき
      // 古い写真がそのまま出る（URL が同じなら id も同じなので当たってしまう）
      for (const id of this.pinIds) if (this.map.hasImage(id)) this.map.removeImage(id);
      this.pinIds = [];
    }
    if (this.map && this.spec) {
      for (const layer of this.spec.layers) if (this.map.getLayer(layer.id)) this.map.removeLayer(layer.id);
      if (this.map.getSource(this.spec.sourceId)) this.map.removeSource(this.spec.sourceId);
    }
    this.map = null;
    this.spec = null;
  }

  /** @param {any} map */
  #attach(map) {
    this.map = map;
    // **スタイルが読み終わる前に addSource すると落ちる。**mmj-ready は Map を作った直後に出る
    this.stopWaiting = whenStyleReady(map, () => this.#add(map));
  }

  /** @param {any} map */
  #add(map) {
    const src = this.getAttribute("src");
    if (!src) return void console.error("[mmj-poi] src に点の GeoJSON の URL が要ります");

    const theme = this.owner?.theme;
    const accent = this.owner?.accent;
    const icons = parseIcons(this.getAttribute("icons"), isSafeLink);
    this.iconUrls = new Set(icons.map((i) => i.url));

    try {
      this.spec = buildPoiSpec({
        id: this.getAttribute("layer-id") || `mmj-poi-${++serial}`,
        src,
        labelKey: this.getAttribute("label-key") ?? undefined,
        // **点を id で引けるようにする。**「いまここ」の印を立てるのに要る
        idKey: this.getAttribute("card-id") ?? undefined,
        // **一目で何屋か分かるようにする。**絵は持ち込む側のもの（D-001）
        iconKey: this.getAttribute("icon-key") ?? undefined,
        icons: icons,
        // **写真を持つ点は、ピンの中に写真を出す。**押す前に分かるように
        pinImage: this.getAttribute("pin-image") ?? undefined,
        // **色は導入側が指定する**（§11）。値 → 色の対応を受け取るだけ
        pinColorKey: this.getAttribute("pin-color-key") ?? undefined,
        pinColors: parsePinColors(this.getAttribute("pin-colors")),
        minZoom: parseCount(this.getAttribute("min-zoom"), POI_DEFAULTS.minZoom),
        // 指定が無ければ、サイトのテーマカラー（`<mmj-map accent>`）を既定にする。
        // 名前は地図のラベルと同じ色を借りる。**ここで色を作らない**
        // **出典と時点は、地図の中に出す。**持ち出された先では、
        // 配布元のページは付いて来ない（`© OpenStreetMap contributors` の隣に並ぶ）
        attribution: this.getAttribute("attribution") ?? undefined,
        color: this.getAttribute("color") ?? accent ?? undefined,
        textColor: this.getAttribute("text-color") ?? theme?.text ?? undefined,
      });
    } catch (error) {
      // 握り潰さない（§8）。ここで黙ると、点が出ない理由が画面にもログにも残らない
      return void console.error("[mmj-poi]", error);
    }

    map.addSource(this.spec.sourceId, this.spec.source);

    // **ピンの写真は、描こうとしたぶんだけ作る。**
    // 先に全件登録すると、1,000 件規模で地図が止まる。MapLibre は
    // **実際に描く画像だけ**を `styleimagemissing` で聞いてくるので、
    // 画面の外もズームで間引かれた点も問い合わせが来ない。
    if (this.spec.pinId !== null) {
      this.pinCleanup = addImageResolver(map, (/** @type {unknown} */ id) => this.#addPinImage(map, id));
    }

    // **絵も写真も、描こうとしたぶんだけ作る**（上の受け口）。
    // 先に登録する必要が無いので、層はそのまま足せる
    for (const layer of this.spec.layers) if (!map.getLayer(layer.id)) map.addLayer(layer);

    // **押す対象は、見える点ではなく当たり判定の層**（直径 36px）。
    // 見える点は 13px しかなく、指で狙うには小さい
    // **ピンを出す点は、写真のところにも当たり判定がある**（座標の上に立つため）。
    // 両方へ同じ操作を繋ぐ——片方だけだと「押せるところと押せないところ」ができる
    for (const hitId of [this.spec.hitId, this.spec.pinHitId]) {
      if (hitId === null) continue;
      map.on("click", hitId, (/** @type {any} */ event) => this.#emit(event));
      map.on("mouseenter", hitId, () => (map.getCanvas().style.cursor = "pointer"));
      map.on("mouseleave", hitId, () => (map.getCanvas().style.cursor = ""));
    }

    this.style.display = "none"; // 点は地図の上に出る。要素そのものは場所を取らない
    this.#mountPicker(map);

    // **`card-id` があるときだけ一覧を読む。**無ければ送りも復元も出ないので、
    // 取りに行く理由が無い（**使わないものを取りに行かない**）
    // **検索窓は読む前に繋ぐ。**読み終えてからだと、それまで打った字が効かない
    this.#mountSearch();
    if (this.getAttribute("card-id")) void this.#loadList(src);
  }

  /**
   * ピンの写真を 1 枚作って、地図へ入れる。
   *
   * **読めなくても穴を開けない。**失敗したら何も入れないので、その点は
   * いままでの丸（または分類の絵）のまま残る。
   *
   * **溜めすぎない。**上限を超えたら古いものから捨てる。捨てた写真は、
   * また描こうとしたときに作り直される（`styleimagemissing` がまた来る）。
   *
   * @param {any} map
   * @param {unknown} id
   * @returns {Promise<boolean>} 自分が引き受けたら `true`
   */
  async #addPinImage(map, id) {
    if (this.spec === null || typeof id !== "string") return false;
    if (map.hasImage(id)) return true;

    // **同じ id が同時に来たら、同じ約束を待たせる**（2 本目に false を返すと警告が出る）
    const pending = this.pinLoading.get(id);
    if (pending !== undefined) return pending;

    // **自分の source のピンだけ。**同じ頁の別の地図の id は読まない
    const parts = pinImageParts(this.spec.sourceId, id);
    if (parts === null) return false;
    // **危ない URL はここで落ちる**（canvas へ読み込む前）
    const url = firstImageUrl(parts.url);
    if (url === null) return false;

    const ratio = typeof devicePixelRatio === "number" && devicePixelRatio > 0 ? devicePixelRatio : 1;
    // **色は id に入っている**（地物ごとに違うため）
    const colors = { color: parts.color, casing: POI_DEFAULTS.haloColor };
    // **分類の絵は切らない。**もともと丸い台で描かれているので、切ると縁が欠ける
    const crop = !this.iconUrls.has(url);

    const task = (async () => {
      const data = await loadPinImage(url, ratio, colors, crop);
      if (data === null) return false;
      if (map.hasImage(id)) return true;
      // **倍率を伝える。**伝えないと、高精細の画面で 2 倍の大きさで出る
      map.addImage(id, data, { pixelRatio: ratio });
      this.pinIds.push(id);
      while (this.pinIds.length > PIN_CAP) {
        const oldest = this.pinIds.shift();
        if (oldest !== undefined && oldest !== id && map.hasImage(oldest)) map.removeImage(oldest);
      }
      return true;
    })();

    this.pinLoading.set(id, task);
    try {
      return await task;
    } finally {
      this.pinLoading.delete(id);
    }
  }

  /**
   * 点の一覧を読む。**読めなくても地図は出す。**
   * @param {string} src
   */
  async #loadList(src) {
    // **読み始めた時の窓だけを相手にする。**読み込み中に付け外しされると窓が作り直され、
    // 古い読み込みの失敗で新しい窓を消してしまう
    const box = this.searchBox;
    try {
      const response = await fetch(src);
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      const json = await response.json();
      // **媒体のプラン順に並べ替える。**一覧・`‹ ›` の送り・`?shop=` の復元は
      // すべてこの配列の順に従うので、**ここ 1 か所で揃う**。
      // 指定が無ければ、いままでどおり GeoJSON の順
      this.features = sortByRank(Array.isArray(json?.features) ? json.features : [], {
        key: this.getAttribute("rank-key"),
        order: parseRankOrder(this.getAttribute("rank-order")),
      });
    } catch (error) {
      // 握り潰さない（§8）。**送りと復元だけが消える**ことを名乗る
      console.error("[mmj-poi] 一覧を読めませんでした。次/前と URL の復元と、名前で探す窓は出ません", error);
      // 「読み込み中…」のまま残さない
      if (box !== null && this.searchBox === box) {
        box.destroy();
        this.searchBox = null;
      }
      return;
    }
    this.#mountList();
    this.#restore();
    this.#watchVisible();
    // **復元の後に渡す。**読み込み中に押された Enter は、URL の店より新しい意思
    if (box === null || this.searchBox !== box) return;
    box.setIndex(
      buildSearchIndex(
        this.features,
        this.getAttribute("card-id") ?? "",
        parseSearchKeys(this.getAttribute("search-keys"), this.getAttribute("card-title")),
      ),
    );
  }

  /**
   * 名前で探す窓を繋ぐ。**`search` に入れ物か `<input>` のセレクタが指定されたときだけ。**
   *
   * **探すのは渡された点だけ**（ジオコーダは持たない・PRD §2・D-033）。
   * 名前で当たらず、置き手が `geocode` をつないでいれば、そちらへ回す。
   *
   * **一覧を読む前に繋ぐ**（索引は `#loadList` が読み終えてから渡す）。
   */
  #mountSearch() {
    const selector = this.getAttribute("search");
    if (selector === null || selector === "") return;

    // **`card-id` が無いと、名前では 1 件も当たらない。**黙って通すと、
    // Enter のたびに住所検索（従量課金かもしれない）へ回ってしまう
    const idKey = this.getAttribute("card-id");
    if (!idKey) return void console.error("[mmj-poi] search には card-id が要ります（点を id で引けないと開けません）");

    const target = findElement(selector);
    if (target === null) {
      // 握り潰さない（§8）。**窓だけが黙って出ないのが一番気づきにくい**
      return void console.error(`[mmj-poi] search の指す入れ物がありません: ${selector}`);
    }

    const listSelector = this.getAttribute("list");
    const list = listSelector ? findElement(listSelector) : null;

    this.searchBox = mountSearch({
      target,
      index: null,
      list,
      className: ensureSearchContrast(popupColorsFrom(this.owner)),
      // **押した瞬間に読む。**読み込んだ後からつないでも効くように
      geocoder: () => this.geocode,
      onOpen: (id) => this.#openAt(indexOfShop(this.features, idKey, id), true),
      onPlace: (lngLat) =>
        this.map?.easeTo({ center: lngLat, zoom: Math.max(this.map.getZoom(), GEOCODE_ZOOM) }),
      onSearch: (detail) => this.#announce("mmj-poi-search", detail),
    });
  }

  /**
   * 一覧を地図へ繋ぐ。**`list` に入れ物のセレクタが指定されたときだけ。**
   *
   * カードは送りボタンで 1 件ずつしか回れない。3 件なら足りるが、
   * **20 件を「探す」ことはできない**。
   *
   * **HTML に一覧があれば、それを繋ぐだけ**（中身には触らない）。
   * 置く側が書いたものは検索にも JS 無しにも効くので、作り直すと
   * **検索に出ていた文字を JS で消す**ことになる。
   * 空の入れ物なら点の一覧から作る（**そちらは検索に効かない**）。
   */
  #mountList() {
    const selector = this.getAttribute("list");
    if (selector === null || selector === "") return;

    const container = document.querySelector(selector);
    if (!(container instanceof HTMLElement)) {
      // 握り潰さない（§8）。**一覧だけが黙って出ないのが一番気づきにくい**
      return void console.error(`[mmj-poi] list の指す入れ物がありません: ${selector}`);
    }

    const entries = listEntries(
      this.features,
      {
        idKey: this.getAttribute("card-id"),
        titleKey: this.getAttribute("card-title"),
        search: location.search,
      },
      writeShopParam,
    );

    const className = ensureListContrast(popupColorsFrom(this.owner));

    this.list = mountList({
      container,
      entries,
      className,
      // **地図を寄せる。**一覧から選んだのに画面の外で開いても、何も見えない
      onPick: (id) => this.#openAt(indexOfShop(this.features, this.getAttribute("card-id"), id), true),
    });
  }

  /**
   * URL の `?shop=` から、その点を開く。
   *
   * **「この店いいよ」と送られた URL を開いた人**が、
   * 地図だけ見せられて終わらないようにするため。
   */
  #restore() {
    const at = indexOfShop(this.features, this.getAttribute("card-id"), readShopParam(location.search));
    if (at < 0) return;
    // **送られた URL では、その点まで地図を寄せる。**
    // 画面の外に開いても、受け取った人には何も見えない
    this.#openAt(at, true);
  }

  /**
   * 動かし終えるたびに、見えている点を知らせる。**最初に 1 回**（一覧を最初から絞れるように）。
   *
   * **点が描かれない倍率（`min-zoom` より引いたとき）でも、範囲の中の点は渡す。**
   * 一覧を絞るかどうかは置く側が決める（`zoom` を添える）。
   */
  #watchVisible() {
    const map = this.map;
    const idKey = this.getAttribute("card-id");
    if (!map || !idKey) return;
    const send = () => {
      const bounds = map.getBounds();
      const ids = visibleIds(
        this.features,
        { west: bounds.getWest(), south: bounds.getSouth(), east: bounds.getEast(), north: bounds.getNorth() },
        idKey,
      );
      if (sameIds(this.lastVisible, ids)) return;
      this.lastVisible = ids;
      this.#announce("mmj-visible", {
        ids,
        total: this.features.length,
        source: this.spec?.sourceId ?? null,
        drawn: map.getZoom() >= this.#minZoom(),
      });
    };
    map.on("moveend", send);
    this.moveCleanup = () => map.off("moveend", send);
    send();
  }

  /**
   * **一覧から選ぶ口。**その点まで寄り、カードを開く（`list` で選んだときと同じ）。
   * **見つからなければ何もしない**（推測した点へ飛ばない）。
   *
   * @param {string | number} id `card-id` の値
   * @returns {boolean} 開けたら `true`
   */
  select(id) {
    const at = indexOfShop(this.features, this.getAttribute("card-id"), id === null || id === undefined ? "" : String(id));
    if (at < 0 || !this.map) return false;
    this.#openAt(at, true);
    return true;
  }

  /** 点が描かれ始める倍率 */
  #minZoom() {
    return parseCount(this.getAttribute("min-zoom"), POI_DEFAULTS.minZoom);
  }

  /**
   * 一覧の n 番目を開く。
   * @param {number} at
   * @param {boolean} move 地図をその点まで寄せるか
   */
  #openAt(at, move) {
    const feature = this.features[at];
    if (!feature) return;
    this.index = at;
    this.#openCard(feature, move);
  }

  /** @param {any} event */
  #emit(event) {
    // **当たり判定を広げたぶん、隣と重なる。**先頭を取ると、
    // 目で見て選んだ点と違うものが開く
    const feature = nearestByPoint(event.features ?? [], event.point, (coordinates) =>
      this.map.project(coordinates),
    );
    if (feature) this.#pick(feature);
  }

  /**
   * 点は canvas の上の絵なので、Tab では届かない。**見えている点を名前の一覧にし、
   * Enter で押したときと同じものを開く**（左下・Tab で届いたときだけ見える）。
   *
   * **`list` で一覧を繋いだ頁には出さない。**そちらが本物のリンクで、もうキーボードで届く。
   * 同じ店の一覧が 2 つあると、どちらを使えばよいか迷わせる。
   *
   * @param {any} map
   */
  #mountPicker(map) {
    if (this.getAttribute("list") || !this.spec) return;
    const layers = [this.spec.hitId, this.spec.pinHitId].filter((id) => id !== null);
    const labelKey = this.getAttribute("label-key") ?? POI_DEFAULTS.labelKey;
    this.picker = mountPicker({
      noun: "点",
      colors: popupColorsFrom(this.owner),
      read: () =>
        pickEntries(map.queryRenderedFeatures({ layers: layers.filter((id) => map.getLayer(id)) }), {
          labelOf: (feature) => feature.properties?.[labelKey],
          center: map.getCenter().toArray(),
        }),
      onPick: (entry) => {
        const before = this.opened;
        this.#pick(entry.feature);
        // **開かなかったら null。**前のカードが残っていても、それを今開いたものとして返さない
        if (this.opened === before) return null;
        // **焦点をカードへ移す。**PC 幅ではカードが左の面になって一覧の上に重なり、
        // 焦点が隠れた行に残った（手元で実際に・2026-12-17）。閉じたら一覧の行へ戻る（`pick-dom.js`）
        const where = this.card?.pane?.() ?? this.card?.content;
        /** @type {HTMLElement | null | undefined} */ (where?.querySelector("button, a[href]"))?.focus();
        return this.popup;
      },
    });
    map.addControl(this.picker, PICK_CORNER);
  }

  /**
   * 点を 1 つ開く。押したときも、キーボードの一覧から選んだときもここを通る。
   * @param {any} feature
   */
  #pick(feature) {
    // **出来事は出すだけで、どこへも送らない。**送り先を決めるのは媒体
    // （「利用者がどこを見たかが第三者に渡らない」が MMJ の主張なので、
    // 部品が勝手に送り始めたら、その主張が嘘になる）
    this.#announce("mmj-poi-click", {
      properties: feature.properties,
      lngLat: feature.geometry.coordinates,
    });

    // **一覧の中の位置が分かるなら、そちらで開く**（次/前と URL が効く）。
    // 分からなければ、押された点そのものを開く（今までどおり）
    const idKey = this.getAttribute("card-id");
    const at = idKey ? indexOfShop(this.features, idKey, feature.properties?.[idKey]) : -1;
    if (at >= 0) this.#openAt(at, false);
    else {
      this.index = -1;
      this.#openCard(feature, false);
    }
  }

  /**
   * 出来事を出す。**どこへも送らない**（何を数えるかは受けた側が決める）。
   *
   * 要素から出せば、地図と `document` まで上がる（0.15.0 から、地図は子を DOM から外さない）。
   * 要素に付けた人・地図に付けた人・document で待つ人、**どれも 1 回だけ**受け取る。
   * **地図からもう 1 回出さない**——0.15.0 の書き換えで 1 か所だけ残り、地図と document で 2 回届いていた。
   *
   * @param {string} name
   * @param {any} detail
   */
  #announce(name, detail) {
    this.dispatchEvent(new CustomEvent(name, { bubbles: true, detail }));
  }

  /** `card-*` で指定された属性名。**推測しない**（媒体ごとに名前が違う） */
  #cardKeys() {
    return {
      title: this.getAttribute("card-title"),
      images: this.getAttribute("card-images"),
      // 写真の提供元が「写真に添えて撮影者名を出すこと」を条件にしていることがある。
      // **リンクは任意**（無ければ名前だけ出し、行は消さない）
      imageCredit: this.getAttribute("card-image-credit"),
      imageCreditHref: this.getAttribute("card-image-credit-href"),
      body: this.getAttribute("card-body"),
      rating: this.getAttribute("card-rating"),
      ratingCount: this.getAttribute("card-rating-count"),
      href: this.getAttribute("card-href"),
      hrefLabel: this.getAttribute("card-href-label"),
      // **どの項目を HTML として読むか。**既定は 1 つも開かない（`rich.js` の頭に理由）
      rich: this.getAttribute("card-rich"),
    };
  }

  /**
   * いま開いている点に「ここ」の印を立てる。**前のものは必ず降ろす。**
   *
   * 降ろし忘れると**開いた点が全部大きいまま**になり、
   * かえってどれが今なのか分からなくなる。
   *
   * @param {unknown} id `card-id` が指す値。無ければ印は立たない
   */
  #mark(id) {
    const map = this.map;
    const source = this.spec?.sourceId;
    if (!map || !source || this.spec?.pickedId === null) return;

    // **同じ点なら触らない。**立て直すと、送るたびに一瞬消える
    const next = id === null || id === undefined || id === "" ? null : String(id);
    if (next === this.picked) return;

    if (this.picked !== null) map.setFeatureState({ source, id: this.picked }, { picked: false });
    if (next !== null) map.setFeatureState({ source, id: next }, { picked: true });
    this.picked = next;
    // **一覧にも同じ印を。**地図と一覧で「いまどれか」が食い違うと、どちらも信用されない
    this.list?.mark(next);
  }

  /**
   * 面が出ている間、点の上に残す小さな吹き出しの中身。**名前だけ。**
   *
   * 読むものは面にある。ここは「どの点の話か」を示すためだけに出す。
   * **文字列から DOM を作らない**（`popup.js` の頭に理由）。
   *
   * @returns {Node | null} 名前が無ければ `null`（空の吹き出しを出さない）
   */
  #miniBalloon() {
    if (this.openTitle === "") return null;
    const node = document.createElement("div");
    node.className = "mmj-popup-text";
    node.textContent = this.openTitle;
    return node;
  }

  /**
   * 押された点のカードを開く。
   *
   * **`card-*` が 1 つも指定されていなければ何もしない。**
   * 勝手に属性名を推測して、関係のない値をカードに出さない。
   *
   * @param {any} feature
   * @param {boolean} [move] 地図をその点まで寄せるか
   */
  #openCard(feature, move = false) {
    const keys = this.#cardKeys();
    if (Object.values(keys).every((value) => value === null)) return;

    const properties = feature.properties ?? {};
    const content = buildCardContent({
      ...mapCardFields(properties, keys),
      // **URL の確かめ方を 2 か所に書かない。**popup.js のものを渡す
      links: buildLinks(properties, parseLinks(this.getAttribute("card-links")), isSafeLink),
      // **本文を HTML として読むのは、置く側が名指ししたときだけ**（`rich.js` の頭に理由）
      bodyRich: isRichField(keys.body, parseRichFields(keys.rich)),
    });
    if (content.length === 0) return; // **空の箱を開かない**

    const map = this.map;
    const where = feature.geometry.coordinates;
    this.where = where;
    // **面の上に出す名前。**矢印で送ったとき、どの点の話かが分かるように
    this.openTitle = String(properties[this.getAttribute("card-title") ?? ""] ?? "");
    this.#mark(properties[this.getAttribute("card-id") ?? ""]);

    this.opened += 1;

    // **開いているなら、中身だけ差し替える。**閉じて開き直すと、
    // 最大化していたら縮み、めくった写真も戻る（**送るたびに元へ戻る**）
    if (this.card && this.popup) {
      this.card.setBody(this.#renderBody(content, feature));
      this.popup.setLngLat(where);
      // **点の上の名前も入れ替える。**入れ替えないと、送った先でも
      // 前の店の名前が点に貼り付いたままになる（実測・2026-09-30）
      this.card.sync?.();
    } else {
      this.#mount(feature, content, where);
    }

    // **送られた URL では、その点まで寄せる。**画面の外に開いても何も見えない
    // **開いたことを出すだけ。**どこへも送らない（何を数えるかは受けた側が決める）。
    // `mmj-poi-click` は「点が押された」、こちらは「カードが開いた」——
    // **URL から復元したときや、隣へ送ったときにも出る**ので、数えるならこちら
    this.#announce("mmj-card-open", {
      properties: feature.properties,
      lngLat: where,
      index: this.index,
      total: this.features.length,
      id: this.getAttribute("card-id")
        ? String(feature.properties?.[String(this.getAttribute("card-id"))] ?? "")
        : null,
    });

    if (move) {
      // **点が描かれる倍率まで寄る。**引いたままだと、カードだけ開いて点が無い
      map.easeTo({ center: where, zoom: focusZoom(map.getZoom(), this.#minZoom()), duration: 400 });
      map.once("moveend", () => this.#fit());
    } else {
      // 1 枚描いてから測る。**出した直後は、まだ位置が決まっていない**
      requestAnimationFrame(() => this.#fit());
    }
    this.#writeUrl(feature);
    void this.#loadLive(feature, content);
  }

  /**
   * カードが地図からはみ出していたら、地図のほうを送って収める。
   *
   * **カードを動かさず、地図を動かす。**吹き出しは地図の座標に貼り付いているので、
   * カードだけずらすと、**指している点から離れてしまう**。
   */
  #fit() {
    const map = this.map;
    if (!map) return;
    const mapRect = map.getContainer().getBoundingClientRect();
    const pane = this.card?.pane?.();

    if (pane?.isConnected) {
      // 全面のときは、送っても地図が見えない。**何もしない**
      const area = visibleArea(mapRect, pane.getBoundingClientRect());
      if (area === null) return;
      // **面を出したら、カードではなく「押した点」を見えるところへ。**
      // 点が面の下に隠れると、**どこの店の話か分からなくなる**
      const at = map.project(this.where);
      const mark = {
        top: mapRect.top + at.y - MARK_HALF,
        bottom: mapRect.top + at.y + MARK_HALF,
        left: mapRect.left + at.x - MARK_HALF,
        right: mapRect.left + at.x + MARK_HALF,
      };
      const [dx, dy] = panDelta(mark, area, MARK_HALF);
      if (dx !== 0 || dy !== 0) map.panBy([dx, dy], { duration: 200 });
      return;
    }

    const element = this.popup?.getElement();
    if (!element) return;
    const [dx, dy] = panDelta(element.getBoundingClientRect(), mapRect);
    if (dx === 0 && dy === 0) return;
    map.panBy([dx, dy], { duration: 200 });
  }

  /**
   * カードの中身を組む。**タブの指定が無ければ、いままでどおり。**
   * @param {any[]} content
   * @param {any} feature
   */
  /**
   * @param {any[]} content
   * @param {any} feature
   * @param {{ label: string, text: string } | null} [live] 取ってきた「いまの情報」
   */
  #renderBody(content, feature, live = null) {
    const properties = feature.properties ?? {};
    // **タブの中身も名指しできる**（決済や品書きこそ強調したい場面が多い）
    const tabs = buildTabs(
      properties,
      parseTabs(this.getAttribute("card-tabs")),
      parseRichFields(this.getAttribute("card-rich")),
    );

    // 曜日ごとの営業時間。**「営業中」とは書かない**（判断しない）
    const hours = parseHours(properties[String(this.getAttribute("card-hours") ?? "")]);
    if (hours.length > 0) {
      tabs.push({ label: "営業時間", node: renderHours(hours, todayKey(new Date())) });
    }

    // 口コミ本文。**書いた人の言葉のまま**（要約しない）
    const reviews = buildReviews(properties, this.getAttribute("card-reviews"));
    if (reviews.length > 0) {
      tabs.push({ label: `口コミ（${reviews.length}）`, node: renderReviews(reviews) });
    }
    // 停留所の時刻表。**時刻は使う側が渡す**（MMJ は持たない・曜日の判断もしない）
    const timetable = buildTimetable(properties, this.getAttribute("card-timetable"));
    if (timetable.length > 0) {
      const clock = new Date();
      tabs.unshift({
        label: "時刻表",
        node: renderTimetable(timetable, { hour: clock.getHours(), minute: clock.getMinutes() }, nextDepartures),
      });
    }
    // **取れたときだけ足す。**取れなければタブそのものが出ない
    return renderTabbed({ parts: content, tabs: live === null ? tabs : [...tabs, live] });
  }

  /**
   * 時間で変わる中身を取りに行く。**開いたときだけ。控えない。**
   *
   * **これを使うと「どの店を開いたか」が配信元に伝わる。**
   * MMJ の部品はどこへも送らないが、**取りに行く先は使う側のサーバー**なので
   * そこには残る。**既定では取りに行かない**（属性が無ければ何もしない）。
   *
   * @param {any} feature
   * @param {any[]} content
   */
  async #loadLive(feature, content) {
    const spec = parseLive(this.getAttribute("card-live"));
    const idKey = this.getAttribute("card-id");
    if (spec === null || !idKey) return;

    const url = liveUrl(spec.template, feature.properties?.[idKey]);
    if (url === null) {
      console.error("[mmj-poi] card-live の URL に {id} がありません（全店で同じものを取りに行きます）");
      return;
    }

    const ticket = this.opened;
    let text = null;
    try {
      // **控えない。**古いクーポンを今日の顔で出さないための機能なので、
      // ここで掴むと目的そのものが消える
      const response = await fetch(url, { cache: "no-store" });
      // **404 は異常ではない。**「この店には、いまの情報が無い」ということ。
      // ここで騒ぐと、**本当の異常（500・切断）が記録に埋もれる**
      if (response.status === 404) return;
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      text = readLiveText(await response.json());
    } catch (error) {
      // 握り潰さない（§8）。**カードは出たままで、このタブだけが出ない**
      console.error("[mmj-poi] いまの情報を取れませんでした", error);
      return;
    }

    // **開き直された後なら捨てる。**別の店の情報を今の店の顔で出さない
    if (text === null || ticket !== this.opened || this.card === null) return;
    this.card.setBody(this.#renderBody(content, feature, { label: spec.label, text }));
  }

  /**
   * 吹き出しとカードを新しく作る。
   * @param {any} feature
   * @param {any[]} content
   * @param {[number, number]} where
   */
  #mount(feature, content, where) {
    const maplibregl = /** @type {any} */ (window).maplibregl;
    const map = this.map;
    // **上限は地図の高さから決める。**地図が画面より小さいと、画面基準では収まらない
    const box = map.getContainer();
    box.style.setProperty("--mmj-card-max", Math.round(box.clientHeight * 0.72) + "px");
    const colors = popupColorsFrom(this.owner);
    const className = ensurePopupContrast(colors);
    ensureCardContrast(colors, className);

    const popup = new maplibregl.Popup(buildPopupOptions(className, CARD_WIDTH)).setLngLat(where);
    this.popup = popup;

    // **閉じ方は 1 つではない。**見出しバーの ✕ でも、地図を押しても閉じる
    // （`closeOnClick`）。**どちらで閉じても URL を戻す**
    popup.on("close", () => {
      if (this.popup !== popup) return; // 次のカードに差し替わったあとは触らない
      this.card?.destroy();
      this.card = null;
      this.popup = null;
      this.index = -1;
      // **印も降ろす。**MapLibre が自分で閉じたときは、こちらの「閉じる」処理が
      // 走らないので、**印が立ったまま・名前が隠れたまま**になっていた
      // （2026-09-30・もう一度押すと吹き出しが消え、名前の無い青い丸だけが残る、
      // という指摘。選ばれた点の名前は地図から消しているので、
      // 印だけ残ると**名前の無い大きな丸**になる）。
      this.#mark(null);
      this.openTitle = "";
      this.#writeUrl(null);
    });

    this.card = mountCard({
      body: this.#renderBody(content, feature),
      container: map.getContainer(),
      popup,
      className,
      // **窓ではなく、地図の入れ物の幅で決める。**
      // 地図が頁の一部に小さく置かれていることがある（LP がまさにそれ）。
      // **窓が広くても、地図が 360px なら、そこに吹き出しは入らない。**
      //
      // 窓の幅で決めていたときは、**頁の横はみ出しにも引きずられた**
      // （実測・2026-09-29。画面 390px の頁が中身のせいで 1343px 幅になっており、
      // スマホなのに「広い画面」と判断して吹き出しで開いていた）。
      // 入れ物の幅なら、**その地図に何が入るか**だけを見ることになる。
      initial: initialCardState({ width: box.clientWidth, rich: needsChrome(content) }),
      // 一覧を読めているときだけ送りボタンを出す
      siblings: this.index >= 0 ? this.features.length : 1,
      onStep: (delta) => {
        this.#announce("mmj-card-step", { delta, index: this.index, total: this.features.length });
        this.#openAt(stepIndex(this.index, delta, this.features.length), true);
      },
      // **広げたら、点が面の裏へ入る。**幅が伸びきってから送る
      // （伸びている最中に測ると、伸びる前の幅で計算してしまう）
      onShape: (state) => {
        // **閉じたら印を降ろす。**残すと、開いていないのに「ここ」が立ったままになる
        if (state === "closed") return void this.#mark(null);
        setTimeout(() => this.#fit(), 260);
      },
      // **面が出ていても、点の上に名前を残す**（どの点の話かが分かるように）
      mini: () => this.#miniBalloon(),
    });
    popup.setDOMContent(this.card.content).addTo(map);
    // **地図へ足した後でないと吹き出しを掴めない。**面が出ているなら、ここで隠す
    this.card.sync?.();
  }

  /**
   * いま開いている点を URL に書く。**`card-id` が無ければ触らない。**
   *
   * `replaceState` を使うので、**戻るボタンの履歴を店の数だけ埋めない**
   * （押して回るたびに履歴が積まれると、頁から出るのに何度も戻ることになる）。
   *
   * @param {any} feature `null` で外す
   */
  #writeUrl(feature) {
    const idKey = this.getAttribute("card-id");
    if (!idKey) return;
    const raw = feature?.properties?.[idKey];
    const id = raw === undefined || raw === null ? null : String(raw);
    history.replaceState(null, "", `${location.pathname}${writeShopParam(location.search, id)}${location.hash}`);
  }
}

/**
 * 地図へ同時に置くピンの写真の上限。
 *
 * **超えたら古いものから捨てる。**捨てた写真は、また描こうとしたときに
 * 作り直される（`styleimagemissing` がまた来る）ので、見た目は変わらない。
 * **1,027 件を全部持つと地図が止まる**ので、画面に出ているぶん＋少しに抑える。
 * **数字は実測で決め直すこと。**
 */
const PIN_CAP = 96;

/**
 * 置く側が書いたセレクタで要素を探す。**書き間違いで点の層ごと止めない。**
 *
 * `querySelector` は `#` のような壊れたセレクタで投げる。投げたまま上がると
 * `#attach` が途中で止まり、**点も URL の復元も出なくなる**。
 *
 * @param {string} selector
 * @returns {HTMLElement | null}
 */
function findElement(selector) {
  try {
    const found = document.querySelector(selector);
    return found instanceof HTMLElement ? found : null;
  } catch (error) {
    console.error(`[mmj-poi] セレクタを読めません: ${selector}`, error);
    return null;
  }
}

/**
 * 写真を雫形のピンに描いて、地図へ渡せる画素にする。
 *
 * **形は `pin.js` の `d` をそのまま使う**（`Path2D` が SVG の `d` を受ける）。
 * 道のり案内の SVG と**同じ文字列**なので、形が食い違わない。
 *
 * **別オリジンの写真には CORS が要る。**canvas から画素を読み戻すため
 * （`getImageData`）、`Access-Control-Allow-Origin` が無いと例外になる。
 * **そのときは `null` を返して、何も入れない**——その点は丸のまま残る。
 *
 * @param {string} url
 * @param {number} ratio 画面の倍率
 * @param {{ color: string, casing: string }} colors
 * @param {boolean} [crop] 写真は中央を正方形に切る。**絵はそのまま丸へ収める**
 * @returns {Promise<ImageData | null>}
 */
async function loadPinImage(url, ratio, colors, crop = true) {
  const scale = Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
  const { width, height, radius } = PIN_PHOTO;
  const pixelWidth = Math.round(width * scale);
  const pixelHeight = Math.round(height * scale);

  try {
    const image = await new Promise((resolve, reject) => {
      const element = new Image();
      // **画素を読み戻すので、許可が要る。**無ければ読み込み自体が失敗する
      element.crossOrigin = "anonymous";
      element.addEventListener("load", () => resolve(element), { once: true });
      element.addEventListener("error", () => reject(new Error(`読めません: ${url}`)), { once: true });
      element.src = url;
    });

    const canvas = document.createElement("canvas");
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
    const context = canvas.getContext("2d");
    if (context === null) return null;
    context.scale(scale, scale);

    const shape = new Path2D(pinPath(PIN_PHOTO));
    context.fillStyle = colors.color;
    // **これは配列の `fill` ではない。**canvas の `fill(path)` で、Path2D を塗る。
    // 規則は名前だけを見ているので、ここだけ外す（配列側の検査は残す）
    // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type
    context.fill(shape);
    context.lineJoin = "round";
    context.lineWidth = 1.5;
    context.strokeStyle = colors.casing;
    context.stroke(shape);

    // **写真は中央を正方形に切ってから入れる。**縦長でも横長でも丸が欠けない。
    // **絵は切らない**——もともと丸い台（`<circle r="11">`）で描かれているので、
    // 切ると縁が欠ける。丸いっぱいにそのまま収める
    const source = /** @type {HTMLImageElement} */ (image);
    const natural = { w: source.naturalWidth || radius * 2, h: source.naturalHeight || radius * 2 };
    const side = crop ? Math.min(natural.w, natural.h) : 0;
    const center = width / 2;
    context.save();
    context.beginPath();
    context.arc(center, center, radius, 0, Math.PI * 2);
    context.clip();
    if (crop && side > 0) {
      context.drawImage(
        source,
        (natural.w - side) / 2,
        (natural.h - side) / 2,
        side,
        side,
        center - radius,
        center - radius,
        radius * 2,
        radius * 2,
      );
    } else {
      context.drawImage(source, center - radius, center - radius, radius * 2, radius * 2);
    }
    context.restore();

    return context.getImageData(0, 0, pixelWidth, pixelHeight);
  } catch {
    // 穴を開けない。**その点は丸（または分類の絵）のまま残る**
    return null;
  }
}
