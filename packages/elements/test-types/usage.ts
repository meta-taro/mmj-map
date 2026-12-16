/**
 * **使う人の側から、配る型を引いてみる。**`pnpm --filter @mmj-map/elements typecheck` で検査する。
 *
 * パッケージの名前（`@mmj-map/elements`）で読む。`package.json` の `types` と `exports` を
 * 通るので、そこが壊れていればここが落ちる。node と MapLibre の型には寄りかからない。
 *
 * `@ts-expect-error` の行は「**型で止まること**」の確かめ。止まらなくなると、ここが落ちる。
 */
import { MmjTimeline, type MmjEvent, type MmjEventDetail } from "@mmj-map/elements";
import { formatClock, readTrack } from "@mmj-map/elements/track";

// 部品の関数（JSDoc から）
declare const timeline: MmjTimeline;
timeline.seek("2005");
timeline.play();
// @ts-expect-error 時点は文字で渡す
timeline.seek(2005);
// @ts-expect-error 部品の中の値は、型に出さない（api.json に無い）
void timeline.timer;

// querySelector で部品の型が引ける
const slides = document.querySelector("mmj-slides");
slides?.go(2);

// 出来事の detail の型（api.json から）
document.addEventListener("mmj-time", (event) => {
  const time: string = event.detail.time;
  const playing: boolean = event.detail.playing;
  void [time, playing];
});
const onSlide = (event: MmjEvent<"mmj-slide">): number => event.detail.index;
void onSlide;
const visible: MmjEventDetail["mmj-visible"] = { ids: [], total: 0, source: null };
void visible;
// @ts-expect-error detail に無い鍵
void ((event: MmjEvent<"mmj-time">) => event.detail.frame);

// 入口ごとの関数
const clock: string = formatClock(90);
void [clock, readTrack];
