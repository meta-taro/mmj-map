# @mmj-map/elements

HTML だけで地図を置くための部品です。**鍵も、閲覧ごとの課金も、地図サーバーも、
ビルド工程もありません**——タイルを自分で配るので、**通信が無いところでも動きます**。
`packages/elements/src/*.js` が素の ESM で、そのまま配られます。

```html
<script type="module">
  import * as maplibregl from "https://cdn.jsdelivr.net/npm/maplibre-gl@6.14.0/dist/maplibre-gl.mjs";
  window.maplibregl = maplibregl;
</script>
<script src="https://cdn.jsdelivr.net/npm/pmtiles@4.5.0/dist/pmtiles.js"></script>
<script type="module" src="/elements/index.js"></script>

<mmj-map tiles="https://tiles.example.com/japan.pmtiles"
         style-url="/styles/modern-dark.json"
         center="135.5023,34.6937" zoom="12" hash>
  <mmj-marker lnglat="135.4959,34.7024" popup="大阪梅田"></mmj-marker>
  <mmj-marker lnglat="135.5258,34.6873" popup="大阪城" color="#8fd3a6" popup-open></mmj-marker>
</mmj-map>
```

手元で動かすなら `pnpm serve` のあと <http://localhost:8787/elements.html>。
点をまとめる例は <http://localhost:8787/cluster.html>。

> **MapLibre 6 は ESM だけを配っています**。上の `<script type="module">` の形で入れてください。
> 5 系のままでも動きます（`peerDependencies` は `>=5`）。
> 詳しくは [CHANGELOG.md](./CHANGELOG.md) の 0.2.0 を読んでください。

<!-- aeo:use-cases — 使いどころ。制約の節より前から動かさないこと（tools/agent-doc が見ています） -->
## どういうときに向くか

**鍵の要る地図 API を、自前配信に置き換えるためのもの**です（MapLibre GL JS と PMTiles の上）。

- 「**地図の請求が、こちらで決められない通信量で増える**」——メーターがありません。
  要る範囲を 1 度切り出してファイルとして配るので、**静的配信がファイル 1 本に課す額**で済みます
- 「**会場に電波が無い**」——ホール・地下・催事場・訓練。タイルは自分で配るファイルで、
  位置は衛星から来るので、**地図も青い点も電波無しで動きます**
- 「**利用者の居場所を第三者へ渡せない**」——どこへも出ません。登録する先も、
  他社の API を叩く通信もありません
- 「**いまある頁の中に地図が欲しいだけ**」——属性を数個書くだけです。
  バンドラもフレームワークもビルド工程も要りません

### どこに何があるか

| 欲しいもの | 場所 |
| --- | --- |
| **属性の全文**（部品ごと・1 回の取得で全部） | <https://meta-taro.github.io/mmj-map/llms-full.txt> |
| 索引と、写して動く最小の 1 枚 | <https://meta-taro.github.io/mmj-map/llms.txt> |
| 通信が無いとき | `node_modules/@mmj-map/elements/llms.txt` |
| 版ごとの変更 | [CHANGELOG.md](./CHANGELOG.md) |
| 実物（全部の例） | <https://meta-taro.github.io/mmj-map/> |

**この README は入口です**。属性を 1 つずつ探すなら上の全文のほうが速く、
エージェントに渡すならそちらを渡してください。

## 属性

### `<mmj-map>`

| 属性 | 意味 |
|---|---|
| `tiles` | PMTiles の URL（必須） |
| `style-url` | スタイル JSON の URL（必須） |
| `center` | `経度,緯度`（GeoJSON と同じ並び）。既定は大阪 |
| `zoom` | 0〜24。既定 12 |
| `hash` | 付けると URL の `#zoom/lat/lon` で場所を持つ |
| `3d` | 付けると建物を押し出す（下記） |
| `pitch` | 傾き 0〜85。既定 0、`3d` を付けたときだけ 45。**`hash` と併用しても効きます**（下記） |
| `accent` | **サイトのテーマカラー 1 色**。高速道路・駅の丸の縁・目印/まとまり/POI の既定色に当たる（下記） |
| `palette-url` | 役割ごとに色を指定した JSON の URL。`accent` より優先する（下記） |
| `cooperative` | 付けると 1 本指はページ送り、2 本指だけ地図が取る。**1 ページに何枚も置くときに要る** |

### `accent` / `palette-url` — サイトの色を当てる

**ほとんどの導入先には、そのサイトのテーマカラーがあります。**
180 行のスタイル JSON を書かせないために、色だけを渡せるようにしてあります。

```html
<!-- 1 色だけ渡す。土台は 6 枚から選ぶ -->
<mmj-map tiles="..." style-url="/styles/modern-light.json" accent="#0A5FFF"></mmj-map>
```

`accent` の 1 色が当たるのは **2 か所だけ**です。

| 当たる | 何 |
| --- | --- |
| `highway` | 高速道路の線。**画面で一番目に入る線** |
| `station` | 駅の丸の縁 |

加えて、`<mmj-marker>` / `<mmj-cluster>` / `<mmj-poi>` の**色を指定しなかったとき**の既定が
この色になります。ポップアップの箱と文字は、**土台のスタイルから借ります**
（明るいスタイルなら明るい箱）。

**地図全体をテーマカラーで塗りません**。塗ると陸・水・建物・道の区別が付かなくなり、
地図として読めなくなります。**もっと広く変えたいときは `palette-url`** を使ってください。

```html
<mmj-map tiles="..." style-url="/styles/modern-light.json" palette-url="./brand.json"></mmj-map>
```

```json
{
  "background": "#FFFFFF",
  "earth": "#FFFFFF",
  "water": "#DCE9F5",
  "buildings": "#EFF2F6",
  "road-minor": "#FFFFFF",
  "road-medium": "#FFFFFF",
  "road-major": "#F4F6F9",
  "highway": "#0A5FFF",
  "highway-casing": "#0842B5",
  "label-city": "#10172A",
  "halo": "#FFFFFF"
}
```

役割は 24 個あります。**書いたものだけが当たり、書かなかったところは土台のまま**です。

`background` `earth` `landcover` `green` `built` `paved` `water` `waterway` `buildings`
`path` `road-minor` `road-medium` `road-major` `highway-casing` `highway` `rail` `boundary`
`station` `station-fill` `label-city` `label-station` `label-neighbourhood` `label-water` `halo`

`accent` と `palette-url` を両方書いたときは `palette-url` が勝ちます（細かいほうを優先）。

**当たらなかったら例外を投げます。** 色を渡したのに 1 つも当たらない地図を黙って出すと、
「指定したのに変わらない」という気づきにくい壊れ方になります。
自前のスタイルに当てるときは、`styles/README.md` のレイヤ id を保ってください。

**こちらは色を作りません**（baseline §11 / D-002）。1 色から陸・水・道の明度を機械的に
振って土台ごと生成する案は、**D-002 が採らなかった案**なので入れていません。
必要なら提案として出します。

#### いま出来ないこと

- **読み込んだあとに `style-url` / `accent` を書き換えても切り替わりません。**
  生成時に 1 回だけ読みます。切り替えたいときは要素を置き直してください
  （`apps/demo/brand.html` がそうしています）

### `3d` — 建物の押し出し

```html
<mmj-map tiles="..." style-url="..." center="135.4959,34.7024" zoom="16" 3d pitch="60"></mmj-map>
```

**タイルは 2D のときと同じものです**。足すデータも、追加の取得もありません。

| | リクエスト | 転送量 |
|---|---|---|
| 2D | 17 | 735,015 B |
| 3D | 17 | 735,015 B |

（梅田 z16 / pitch 60 の同一視点で実測・2026-09-20）

変わるのは描き方だけなので、**スタイルの決定ではなく、置く側の切り替え**にしてあります。
手書きスタイル（`styles/modern-dark.json`）は書き換えません。読み込んだ後のオブジェクトへ
押し出しレイヤを 1 枚足すだけです。

知っておくべきことが 3 つあります。

- **高さを持つ建物だけが立ちます**。実測で **3 割ほどが `height` を持ちません**
  （梅田 12,166/17,651・難波 20,383/29,435）。持たないものは 2D のまま平らに残ります。
  **既定値で埋めていません**。データに無い高さを、あるように見せないためです
- **色は決めていません**。押し出す面の色は、スタイルの 2D 建物レイヤが持っている
  `fill-color` をそのまま読みます。ここで新しい色を作ると、人が決めていない配色が
  既成事実になります
- **陰影は MapLibre の既定のままです**。面ごとの明暗を決めていません。
  `DESIGN.md` に 3D の規定が無いため、**仮置き**です


イベント: `mmj-ready`（`detail.map` に MapLibre の Map）／ `mmj-error`。

### `<mmj-marker>`

| 属性 | 意味 |
|---|---|
| `lnglat` | `経度,緯度`（必須） |
| `popup` | 押したときに出す文字 |
| `image` | 吹き出しに載せる写真の URL（**http / https と相対パスだけ**） |
| `image-alt` | 写真の代替テキスト。省くと `popup` の文字を使う |
| `popup-body` | 吹き出しの 2 行目（住所など）。**折り返す**ので長くても地図の外へ伸びない |
| `popup-href` | 吹き出しに置くリンク（ホームページなど）。**http / https / mailto / tel だけ** |
| `popup-href-label` | リンクの文字。省くと「詳しく見る」 |
| `popup-open` | 最初から開いておく |
| `color` | 目印の色 |
| `draggable` | 付けると、ピンを指・マウス・矢印キーで動かして位置を直せる。直した位置は `mmj-marker-move` で届く |
| `drag-radius` | 動かせる範囲（m）。外へは出ない。範囲は地図に薄く描く |

```html
<mmj-marker id="shop" lnglat="135.4959,34.7024" popup="サンプル商店" draggable drag-radius="40"></mmj-marker>
<script type="module">
  const map = document.querySelector("mmj-map");
  map.addEventListener("mmj-marker-move", (event) => saveDraft(event.detail.lng, event.detail.lat));
  resetButton.addEventListener("click", () => map.getPart("shop").reset());
</script>
```

### `<mmj-cluster>`

点が多いときに、まとめて描きます。**まとめる計算は MapLibre の GeoJSON source が
持っている**ので、この部品は 3 枚のレイヤを排他の filter で置くだけです（D-011）。

```html
<mmj-map tiles="..." style-url="...">
  <mmj-cluster src="./data/sample-points.geojson" radius="50" max-zoom="14"></mmj-cluster>
</mmj-map>
```

| 属性 | 意味 |
| --- | --- |
| `src` | 点の GeoJSON の URL（必須） |
| `radius` | まとめる距離（px）。既定 50 |
| `max-zoom` | ここより寄ると、まとめずに 1 点ずつ出す。既定 14 |
| `color` | まとまりの色。既定は MapLibre の Marker と同じ `#3FB1CE` |
| `text-color` | 件数の文字色と、丸の縁の色。既定 `#111418` |
| `point-color` | ばらの点の色 |
| `layer-id` | source / layer の名前。既定は自動で振る（同じページに複数置ける） |
| `id-key` | 点を言い当てる属性名。**付けると導入先の一覧と繋がります**（下の例）。押した点を描き分けます |
| `weight-key` | 件数を持つ属性名。**まとまりの数を、点の数ではなく件数の合計にします**（丸の形のときだけ） |

- **まとまりを押すと、それが解ける倍率まで寄ります。**
- **ばらの点を押すと `mmj-cluster-point` が飛びます**（`detail.properties` /
  `detail.lngLat`）。要素・`<mmj-map>`・`document` のどこで待っても届きます。ポップアップを出すかどうかは**使う側が決めます**。
  ここで決めると厚くなるので、部品は中身を渡すところで止めています。
- **件数は色ではなく大きさで表しています**。色の段階は配色を決める行為で、
  凡例が無いまま出すと読む人ごとに違う意味に読まれます（baseline §11 / D-011）。
  既定の 2 色は**新しく作った色ではなく**、MapLibre の既定値と
  `styles/modern-dark.json` に既にある値です。**DESIGN.md が埋まるまでの仮置きです。**

#### まち針と、種別の割合の輪（`pin="machibari"`）

丸い点は、どこを指しているか分からず、密集すると重なって読めません。
`pin="machibari"` を付けると、**寄った縮尺ではまち針の斜め刺し、引いた縮尺では件数と種別の割合の輪**で描きます。
付けなければ、これまでどおり丸です。

```html
<mmj-cluster src="./data/shops.geojson" max-zoom="14" pin="machibari"
  pin-color-key="kind" pin-colors="bar:#a66bff,cafe:#ff4fa3" id-key="id"></mmj-cluster>
```

| 属性 | 意味 |
| --- | --- |
| `pin` | `machibari` でまち針と輪。省くと丸 |
| `pin-color-key` | 種別を持つ属性名（例 `kind`） |
| `pin-colors` | `種別:色` を `,` で並べる。**色は使う側が決めます**（16 進のみ）。対応に無い種別は `point-color` |
| `id-key` | 点を言い当てる属性名。**付けると、押した点の針が真上に立ち、玉が大きくなります**。何も無い所を押すと戻ります |
| `count-color` | 輪の中の件数の色。既定は地図の上の字の色 |

- **針の先が位置を指します**。玉は右上へ 30° ずらして描くので、店が密集しても先どうしは重なりません
- 輪の割合は、MapLibre の `clusterProperties` が種別ごとに数えます（**自前で集計していません**・D-011）
- 輪とまち針の絵は、**描こうとしたぶんだけ**作ります（画面の外の点の絵は作りません）
- 玉は直径 10px ですが、**押せる範囲は玉の周り 36px** です。重なったときは、押した所にいちばん近い玉を選びます
- 寸法と角度は、人が作った試作の値をそのまま写しています（針 0.6px・灰色・30°）

#### 一覧と繋ぐ・駅ごとに「店 ◯ 件」

一覧の見た目は作りません。地図を動かし終えるたびに `mmj-visible` で見えている点の id が届き、
`<mmj-map>` の `select(id)` でその点まで寄って選びます（`<mmj-poi>` でも `card-id` があれば同じです）。

```html
<mmj-cluster src="./stations.geojson" id-key="id" weight-key="shops"></mmj-cluster>
<script type="module">
  const map = document.querySelector("mmj-map");
  map.addEventListener("mmj-visible", (event) => showOnly(event.detail.ids));
  row.addEventListener("click", () => map.select(row.dataset.id));
</script>
```

`weight-key` は、店に座標が無く駅ごとの件数だけあるときに使います（数えるのは使う側です）。

### `<mmj-route>` — 経路と案内の吹き出し

```html
<mmj-map tiles="..." style-url="...">
  <mmj-route src="/data/route.geojson" fit></mmj-route>
</mmj-map>
```

| 属性 | 意味 |
| --- | --- |
| `src` | 経路の GeoJSON の URL（**必須**） |
| `fit` | 付けると、経路ぜんぶが入るところまで寄せる |
| `color` | 線の色。既定は `<mmj-map accent>`、無ければ `#3FB1CE` |
| `casing-color` | 縁取りの色。既定は地図の地色 |
| `width` | 線の太さ（px）。既定 6。縁取りは +4 |
| `step-key` | 案内文を読む属性名。既定 `instruction`（媒体ごとに違うため） |
| `step-color` | 案内の目印の色。既定は `<mmj-map accent>` |
| `layer-id` | source / layer の名前。既定は自動（同じページに複数置ける） |

渡す GeoJSON はこの形です。

```json
{
  "type": "FeatureCollection",
  "features": [
    { "type": "Feature", "properties": {},
      "geometry": { "type": "LineString", "coordinates": [[135.49,34.70],[135.50,34.69]] } },
    { "type": "Feature", "properties": { "instruction": "コンビニを左折" },
      "geometry": { "type": "Point", "coordinates": [135.495,34.695] } },
    { "type": "Feature", "properties": { "instruction": "橋を渡って右手", "image": "./corner.jpg" },
      "geometry": { "type": "Point", "coordinates": [135.50,34.69] } }
  ]
}
```

**後から足せます**。案内の点だけ増やした GeoJSON を渡せば、そのぶんだけ吹き出しが増えます。
AI に経路と案内文を作らせて、この形で渡す使い方を想定しています。

置き終わると `mmj-route-ready` が要素と `<mmj-map>` の両方へ飛びます（`detail.steps` が案内の件数）。
**0 件でも気づけるように**、件数を画面へ出すことを勧めます。

#### 現在地で案内する（`locate`・0.17.0）

```html
<mmj-route src="/routes/shop-123.geojson" fit steps ends locate></mmj-route>
```

「現在地で案内」の釦を押すと、現在地を**経路の線の上へ寄せて**描き、「次の角まで ◯m」とその角の写真を出します。
**位置はどこにも送りません**。埋め込み（iframe）では、埋め込む側に `allow="geolocation"` が要ります（HTTPS の頁だけ）。
詳しくは [`docs/elements/README.md`](https://github.com/meta-taro/mmj-map/blob/develop/docs/elements/README.md)。

#### **経路は計算しません**

計算には道路グラフとルーティングエンジンが要り、それは D-003（地図サーバーを立てない）の
外側です。**作るのは外**（ルーティング API でも、AI でも）で、ここは描くだけです。
「データを持たない。表現を持つ」の形そのものです。

### `<mmj-route-editor>` — 管理画面で道案内の線を引く（0.14.0）

`<mmj-route>` に渡す GeoJSON を、**地図を押して作る**部品です。店の管理画面に置き、
駅の出口から店までの線と、案内の点（ひとこと・写真）を人が置きます。

```html
<mmj-map tiles="..." style-url="..." center="135.4991,34.6980" zoom="16">
  <mmj-route-editor from="A2 出口" to="ホテル月" fit></mmj-route-editor>
</mmj-map>
<input type="hidden" name="route" id="route">

<script type="module">
  document.querySelector("mmj-map").addEventListener("mmj-route-change", (event) => {
    document.getElementById("route").value = event.detail.text; // 保存する GeoJSON
  });
</script>
```

| 属性 | 意味 |
| --- | --- |
| `value` | 保存してある GeoJSON（文字）。ここから編集を始める |
| `src` | 保存してある GeoJSON の URL（`value` が無いとき） |
| `from` / `to` | 出発・到着の名札（`<mmj-route ends>` が出す名前） |
| `fit` | 付けると、読んだ経路が入るところまで寄せる |
| `color` | 線と点の色。既定は `<mmj-map accent>` |
| `step-key` | ひとことを書く属性名。既定 `instruction`（`<mmj-route step-key>` と揃える） |
| `walk-speed` | 「徒歩 ◯ 分」の 1 分の距離（m）。既定 80 |
| `controls` | 操作の帯を置く隅。既定 `top-left` |

**操作**（指・マウス・キーボードの 3 つとも）

- **線を引く**: 地図を押すと、線の終わりに点が足されます。点は掴んで動かせます。点を押すと「この点を消す」
- **案内を置く**: 地図を押すと点が立ち、**ひとこと**と**写真の URL** を打つ欄が開きます。線の点のすぐそばを押すと、その点の上に置きます
- **キーボード**: 地図を矢印キーで送って「真ん中に置く」。点に焦点を置いて矢印キーで動かし（Shift で大きく）、Delete で消します
- 「1 つ戻す」「全部消す」（全部消しても戻せます）

**受け取るもの**: 変わるたびに `mmj-route-change` が要素と `<mmj-map>` の両方へ飛びます
（最初に読み終えたときも `reason: "load"` で 1 回）。

| `detail` | 中身 |
| --- | --- |
| `geojson` / `text` | 保存する GeoJSON（オブジェクト / 文字） |
| `meters` / `minutes` | 線の長さ（10m 単位）と徒歩の分数 |
| `points` / `steps` | 線の点の数・案内の数 |
| `issues` | **地図に出ないもの**（線の点が 2 つ未満・ひとことが空の案内・使えない写真の URL）。保存の前に人へ見せてください |
| `reason` | `load` `line` `step` `move` `words` `remove` `undo` `clear` `set` `names` |

外から入れ直すときは、部品の `value` に入れます。

```js
const editor = document.getElementById("editor"); // <mmj-route-editor id="editor">
editor.value = savedText; // 文字でも GeoJSON でも。「1 つ戻す」の履歴は消えます
editor.undo();
```

- **経路は計算しません**。道に沿わせるのは人の目です（地図の道の上を押していきます）
- 写真は URL を打つだけです。**上げる仕組みは置く側の管理画面のもの**を使ってください
- 線は 1 本だけです。読んだ GeoJSON に線が 2 本あれば、1 本目を編集します
- 判断は `route-edit.js`（純粋関数）にあり、`toGeoJSON` などを直接は公開していません（`<mmj-route>` が読む形で出すことだけを約束します）

### 吹き出しに写真を載せる

`<mmj-marker>` と `<mmj-route>` の案内、どちらにも載ります。

```html
<mmj-marker lnglat="135.5023,34.6937" popup="北浜の店" image="./shop.jpg" image-alt="店の外観"></mmj-marker>
```

| 属性 | 意味 |
| --- | --- |
| `image` | 写真の URL。**http / https と相対パスだけ** |
| `image-alt` | 代替テキスト。省くと `popup` の文字を使う |

**`setHTML` を使っていません**。媒体が登録した文字列をそのまま HTML として実行すると、
`<img onerror=...>` の 1 行で、その地図を置いたページ全体が乗っ取られます。
`createElement` と `textContent` だけで組むので、**文字が HTML として解釈される経路が
そもそも存在しません**（baseline §21）。

同じ理由で、`javascript:` と `data:` の画像は**黙って落とします**。
`data:` は「画像に見せかけた SVG」からスクリプトが走る経路があるためです。

### `<mmj-poi>`

**利用者が自分で持っている POI** を、ベース地図の上に重ねます。
ベース地図（Protomaps / OSM）には触りません。**MMJ はデータを持ちません**（D-001）。

```html
<mmj-map tiles="..." style-url="...">
  <mmj-poi src="/data/our-poi.geojson" label-key="shop_name" min-zoom="15"></mmj-poi>
</mmj-map>
```

| 属性 | 意味 |
| --- | --- |
| `src` | 点の GeoJSON の URL（必須） |
| `label-key` | 名前を取る属性名。既定 `name`（媒体ごとに `title` / `shop_name` と違うため） |
| `min-zoom` | ここから出す。既定 13。**件数を知っているのは持ち込む側だけ**なので既定を当てにしない |
| `color` / `text-color` | 点と名前の色。既定は `<mmj-cluster>` と同じ扱い（新しい色を作っていない） |
| `layer-id` | source / layer の名前。既定は自動 |

- **押すと `mmj-poi-click` が飛びます**（`detail.properties` / `detail.lngLat`）。
  何を出すかは使う側が決めます。
- **名前は衝突したら消えます**（`text-allow-overlap: false`）。重ねて出しても読めないためで、
  **点は残るので場所は分かります**。実物（`2026-09-17-poi-z15.jpg`）でも 8 点中 1 つの名前が
  衝突で消えています。
- `<mmj-cluster>` との使い分け: **まとめたいときはクラスタ、1 点ずつ名前を出したいときはこちら。**

#### 押したときにカードを出す（`card-*`）

`mmj-poi-click` を自分で受けずに、**部品にカードを出させる**こともできます。
写真・星・タブ・曜日ごとの営業時間・ラベル付きリンクまで、GeoJSON の属性から組みます。

```html
<mmj-poi src="/data/shops.geojson"
         card-title="shop_name" card-images="photos" card-body="description"
         card-tabs="品書き:menu,クーポン:coupon,営業時間:hours"></mmj-poi>
```

- `card-live` — 時間で変わる中身は、**開いたときに取りに行く**
- `card-rich` — 項目を名指ししたときだけ、本文を HTML として読む（既定は文字のまま・D-031）
- 開いている店は `?shop=` に残るので、**その 1 軒を開いた状態で共有できます**

**属性は 20 を超えるので、ここには並べません。**
全文は <https://meta-taro.github.io/mmj-map/llms-full.txt>、実物は
<https://meta-taro.github.io/mmj-map/shops.html>。

### `<mmj-circle>` — ここから半径◯ m

```html
<mmj-circle center="139.8850,35.6305" radius="800"></mmj-circle>
<mmj-circle center="139.8850,35.6305" radius="1600" color="#ffa03c"></mmj-circle>
```

「駅から 800 m」「この避難所の受け持ち範囲」を描きます。**円は地図の上の実寸**で、
拡大しても縮小しても同じ距離を表します。**外部サービスもデータも要りません**（幾何だけ）。

```html
<mmj-circle center="139.7006,35.6896" radius="600" blur="400" label="新宿駅のあたり"></mmj-circle>
```

**場所が「駅のあたり」のような範囲でしか分からないときは、`blur`（m）で縁をぼかします。**
点で出すと、実際より正確そうに見えて誤読を生むためです。`label` で中心に名札を置けます。
範囲の縁までの距離（中にいれば 0）は `@mmj-map/elements/area` の `distanceToArea` で測れます。
描くのは店の範囲までにしてください。人ひとりの今いる場所には使わないでください。

### `<mmj-raster>` — 重ねる

```html
<mmj-raster src="https://example.com/rain/{z}/{x}/{y}.png" opacity="0.6"></mmj-raster>
```

雨雲・ハザード・地盤・空中写真のように、**すでにタイルになっているもの**を上に乗せます。
出典の表示（`attribution`）を付けられます。

> **実在のタイルは同梱していません**。OSM の公式タイルは商用と大量アクセスを認めておらず、
> 国土地理院のものは測量成果の利用にあたるかの判断が要ります（PRD §2）。
> デモで重ねているのは自前で作った格子です。

### `<mmj-fill>` — 面を値で塗り分ける

```html
<mmj-fill src="./data/flood.geojson" value-key="depth"
          steps="0.5:#cfe8ff,1:#8ec6ff,3:#3b82f6,5:#1e3a8a"
          legend="浸水深（m）"
          attribution="出典：○○市 洪水浸水想定区域図（○年○月時点）"></mmj-fill>
```

浸水深・地盤・震度のように、**面と数値が対になっているもの**を段階で塗ります。
色の段は書く側が決めます（**外界が決めている配色を、こちらで作り替えないため**）。

「守谷市」「つくば駅周辺」のような**名前の付いた範囲**は、`color` で 1 色に塗り、
`blur`（地表の m）で縁から外へ薄くし、`label-key` の属性を名札にできます。
形の内側は削らず、縁の線は引きません。

```html
<mmj-fill src="./data/areas.geojson" color="#8fa9b8" blur="300" label-key="name"></mmj-fill>
```

## まち針だけを借りる（maplibre-gl を直に使っている頁）

要素を置かずに、`<mmj-cluster pin="machibari">` と同じまち針を使えます。

```js
import { needleImage, needleLayout } from "@mmj-map/elements/machibari";

for (const picked of [false, true]) {
  const pin = needleImage({ color: "#e4572e", picked });
  if (pin) map.addImage(picked ? "pin-picked" : "pin", pin.image, { pixelRatio: pin.pixelRatio });
}

map.addLayer({
  id: "shops",
  type: "symbol",
  source: "shops",
  layout: { "icon-image": "pin", ...needleLayout() },
});
```

**`needleLayout()` を必ず混ぜてください**。針先を座標へ合わせるのはこれです。混ぜないと絵の真ん中が座標に乗り、針先は別の場所を指します。
選んだ点は `"icon-image": "pin-picked"` と `...needleLayout(true)` の層を別に置きます（真上に立ち、針先に白い点が出ます）。

## 海岸線と県境だけを取り出す（`@mmj-map/elements/outline`）

地図の部品を使わずに、**図の下地として海岸線と都道府県境だけ**がほしいとき
（台風の進路予想図を SVG で自前で描いている頁など）。デモと同じ Protomaps のベースタイルから取り出します。
**新しいデータは持たず、サーバーも立てません**（PMTiles を HTTP Range で読みます）。ブラウザでも Node でも同じに動きます。

```js
import { PMTiles } from "pmtiles";
import { extractOutline, svgHeight, toSvgPath } from "@mmj-map/elements/outline";

const bbox = [128, 30, 146, 46]; // [西, 南, 東, 北]
const outline = await extractOutline({ source: new PMTiles("https://example.com/japan.pmtiles"), bbox, zoom: 5 });

const width = 600;
const height = svgHeight(bbox, width); // 縦横の比を崩さない高さ
const path = (kind) =>
  toSvgPath(outline.features.filter((f) => f.properties.kind === kind), { bbox, width, height });

svg.innerHTML = `
  <path d="${path("land")}" fill="#f2efe6"/>
  <path d="${path("region")}" fill="none" stroke="#9a8f80" stroke-dasharray="2 2"/>
  <path d="${path("coastline")}" fill="none" stroke="#2f4a5c" stroke-linecap="round" stroke-linejoin="round"/>
  <text>${outline.attribution}</text>`;
```

- 返す `kind` は `land`（陸の面）・`coastline`（海岸線）・`country`（国境）・`region`（都道府県境）。
  `boundaries: ["county"]` を渡すと市区町村境も返します
- **陸は塗りだけ、輪郭は `coastline` で引いてください**。陸の面にはタイルの「のりしろ」が付いていて、
  隣のタイルと重なるので継ぎ目に隙間が出ません。輪郭を陸の面の縁で引くと、タイルの縁が線として出ます
- 線はタイルの縁で切れています。**`stroke-linecap="round"` で引くと切れ目は見えません**
- 面は SVG の既定（`fill-rule="nonzero"`）で塗ってください。`evenodd` だと重なった所が抜けます
- **粗さはズームで選びます**（独自に間引いていません）。日本全体なら z4〜5、九州なら z6〜7 が目安です
- 1 回で読むタイルは 64 枚までです。超えると読まずにエラーを返します（ズームを下げてください）
- 書庫に無いタイルは `missing` に数えて返します。黙って欠けた形を返しません
- 投影は `projection: "mercator"`（既定）か `"equirectangular"`（正距円筒）
- **`outline.attribution`（`© OpenStreetMap contributors`）を図のどこかに出してください**。元のデータは ODbL です

## この部品が引き受けていること

1. `pmtiles` プロトコルの登録（1 回だけ）
2. スタイルの取得と `__TILES_URL__` の差し替え（**組み立てるのは URL だけで、色ではない**）
3. **帰属表示**（`attributionControl` を消せない形で渡す・ODbL）と
   **CJK フォントの既定**（`localIdeographFontFamily`）
4. 失敗したときに**白い地図ではなく理由を画面へ出す**
5. 子要素への map の受け渡し（`mmj-ready` を待つので、読み込み順で崩れない）

## 厚さの判断（PRD §3 の止め条件）

**素の MapLibre を呼ぶのと変わらない厚さなら、この部品は要りません。**
実測で比べます。

| 画面 | 地図を出すために書いた JS |
|---|---|
| `apps/demo/index.html`（素の MapLibre） | 約 40 行 |
| `apps/demo/elements.html`（部品） | **10 行**（属性を配信元へ向ける部分だけ。目印 3 つは HTML） |

差が出ているのは、上の 1〜4 が**呼ぶ側から見えなくなる**ためです。
特に **2 と 3 は、忘れても画面が白くならずに静かに間違う**（帰属表示が消える・
字が出ない）ので、既定に埋める価値があります。

**ここから厚くしない**のが約束です。地図の状態を抱え込む、独自のイベント体系を作る、
スタイルを組み立てる — これらをやり始めたら、素の MapLibre より薄いという根拠が消えます。

## 実物

![部品で置いた目印](https://raw.githubusercontent.com/meta-taro/mmj-map/develop/docs/screenshots/2026-09-17-elements-markers.jpg)

![ポップアップ](https://raw.githubusercontent.com/meta-taro/mmj-map/develop/docs/screenshots/2026-09-17-elements-popup.jpg)

200 点を `<mmj-cluster>` で置いたところ（z11 でまとまり、z15 でばらける）。
**この 200 点は合成データで、実在の場所ではありません**（`apps/demo/data/README.md`）。

![点をまとめたところ](https://raw.githubusercontent.com/meta-taro/mmj-map/develop/docs/screenshots/2026-09-17-cluster-z11.jpg)

![寄るとばらける](https://raw.githubusercontent.com/meta-taro/mmj-map/develop/docs/screenshots/2026-09-17-cluster-z15.jpg)

自前の POI を `shop_name` から出したところ。**中央の丸い建物（京セラドーム）に名前が
付いていないのは、ベースのスタイルに POI レイヤが無いから**です。
**配るスタイルは駅だけを描いています**（駅以外の POI は、置く側が自分で足します）。

![自前の POI](https://raw.githubusercontent.com/meta-taro/mmj-map/develop/docs/screenshots/2026-09-17-poi-z15.jpg)

## まだやっていないこと（S2 の残り）

- **React / Vue のラッパ**（S3 / S4）。Web Components はそのまま使えるので、
  ラッパが薄くならないなら作りません。

## 実装のときに実測で見つけたこと

- **暗いページに置くと、ポップアップの文字が読めなくなる。**
  MapLibre のポップアップは白地で、文字色をページから継承します。
  暗いページ（`color: #e7e9ee` など）だと白地に明るい文字になります。
  部品側で文字色だけ戻しています（`.mmj-popup`）。**配色を決めているのではなく、
  MapLibre が元々想定している対比へ戻しているだけ**です。
- **属性は部品を読み込む前に入れる。** 逆にすると、属性が付く前に
  `connectedCallback` が走り「配信先が無い」と言って終わります。
- **`mmj-ready` の時点では、まだ source を足せない。** `mmj-ready` は Map を作った直後に
  出ますが、そこではスタイルがまだ読み終わっていません。`addSource` すると例外になります。
  `<mmj-cluster>` は `isStyleLoaded()` を見て、必要なら `load` を待ってから足しています。
- **GeoJSON を配るとき、content-type が `application/octet-stream` だと紛らわしい。**
  MapLibre は中身を見に行くので描けますが、掴んだ側が何のファイルか分かりません。
  `tools/serve` に `.geojson` → `application/geo+json` を足しました。

### `hash` と `pitch` を一緒に使うとき

**MapLibre の hash は `#zoom/lat/lng/bearing/pitch` の 5 要素です。**
3 要素しか書かれていない URL を開くと、**bearing と pitch が 0 に戻されます。**

そのままだと、**3D のページを URL で渡した相手の画面では建物が平らになります。**
実際にそうなりました（2026-09-20・撮って気づいた）。

```
#16/34.7024/135.4959        → pitch 0 に戻る。建物が立たない
#16/34.7024/135.4959/0/60   → 立つ
```

**部品側で当て直しています**。hash が pitch を持っていないときだけ、
属性の `pitch` を地図へ当て直します。**持っているときは触りません**
（利用者が URL で指定した角度を奪わないため）。
