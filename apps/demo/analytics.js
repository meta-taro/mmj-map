/**
 * 公開デモの頁だけで、どの頁が見られたかを数える（decisions.md の D-047）。
 *
 * - 送るのは**頁の表示だけ**。独自のイベントは足さない
 * - 送る場所は**頁の住所だけ**。`?` と `#` の先（選んだ見本や店・地図の位置）は外す
 * - **npm で配る部品には入れない**（導入した先の頁で MMJ が何かを送ることはない）
 * - 公開先（meta-taro.github.io）の外では動かない。手元の確認や画面の検査を数えないため
 */

const MEASUREMENT_ID = "G-NQTG8SG4W4";
const PUBLIC_HOST = "meta-taro.github.io";

/**
 * 頁の住所（`?` と `#` を外したもの）。住所として読めなければ空。
 *
 * @param {string} href
 * @returns {string}
 */
export function pageAddress(href) {
  try {
    const url = new URL(href);
    return `${url.origin}${url.pathname}`;
  } catch {
    return "";
  }
}

function start() {
  if (typeof location === "undefined" || location.hostname !== PUBLIC_HOST) return;
  const layer = (globalThis.dataLayer = globalThis.dataLayer ?? []);
  // gtag.js は arguments の形で積まれたものを読む（配列にすると読まれない）
  const gtag = function () { layer.push(arguments); };
  const page = { page_location: pageAddress(location.href), page_referrer: pageAddress(document.referrer) };
  gtag("js", new Date());
  // **`config` に渡すだけでは、あとの送信（スクロールなど）に `?` の先が残る。**`set` で全部に効かせる。
  // ただし最初の頁の表示だけは、gtag が読み込んだ時点の URL で送り、ここでは外せない
  // （2026-12-25 に本番で送られた中身を見て確かめた）。そこは解析の側の設定で外す（D-047）
  gtag("set", page);
  gtag("config", MEASUREMENT_ID, page);
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`;
  document.head.append(script);
}

start();
