/**
 * **出来事の `detail` の型（`api.json` に手で書いたもの）を、ソースの型と突き合わせる。**
 *
 * `pnpm agent-doc:check` が照らすのは `detail` の**鍵**だけで、しかもソースで見える分だけ
 * （`...state` のように広げた中身や、値の型は見えない）。実際に、型を配る作業の中で
 * `api.json` の誤りが 3 つ見つかった（`offset` の書き落とし・`issues` の型・`kmh` の型）。
 *
 * ここでは、**`detail` を作っている関数の型**と、一覧の型が同じかを型で確かめる。
 * 食い違えば `pnpm --filter @mmj-map/elements typecheck` が落ちる。
 */
import type { MmjEventDetail } from "@mmj-map/elements";

import type { moveDetail } from "../types/drag.js";
import type { FollowState } from "../types/follow.js";
import type { Journey } from "../types/journey.js";
import type { Place } from "../types/nearby.js";
import type { editIssues } from "../types/route-edit.js";
import type { mountSearch } from "../types/search-dom.js";
import type { speedAt, trackSpan } from "../types/track.js";

/** 2 つの型が同じなら true（片方向に入るだけでは true にならない） */
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
/** `Source` を `Listed` として受け取れるなら true（一覧の型が、ソースより粗いことを許す所だけに使う） */
type Accepts<Listed, Source> = [Source] extends [Listed] ? true : false;

/** 型が true でなければ、ここで落ちる */
function assert<T extends true>(): T | undefined {
  return undefined;
}

type Detail<Name extends keyof MmjEventDetail> = MmjEventDetail[Name];
type Only<T, K extends keyof T> = { [P in K]: T[P] };
/** 交わり（`A & B`）を 1 つの形に開く。`Equal` は交わりと開いた形を別物と見るため */
type Flat<T> = { [P in keyof T]: T[P] };

// <mmj-marker>：moveDetail に、元の位置・戻したか・id を足して渡す
assert<Equal<Only<Detail<"mmj-marker-move">, "lng" | "lat" | "lngLat" | "moved">, ReturnType<typeof moveDetail>>>();

// <mmj-route locate>：FollowState に、誤差の半径を足して渡す
assert<Equal<Detail<"mmj-route-locate">, Flat<FollowState & { accuracy: number }>>>();

// <mmj-route-editor>：地図に出ないものの一覧
assert<Equal<Detail<"mmj-route-change">["issues"], ReturnType<typeof editIssues>>>();

// <mmj-poi> の検索窓：検索の部品が渡すもの
type SearchDetail = Parameters<Parameters<typeof mountSearch>[0]["onSearch"]>[0];
assert<Equal<Detail<"mmj-poi-search">, SearchDetail>>();

// <mmj-track>
assert<Equal<Only<Detail<"mmj-track-ready">, "start" | "end" | "duration" | "meters">, ReturnType<typeof trackSpan>>>();
assert<Equal<Detail<"mmj-track-time">["kmh"], ReturnType<typeof speedAt>>>();

// <mmj-nearby>
assert<Equal<Detail<"mmj-nearby">["places"], Place[]>>();

// <mmj-journey>：行程の中身は細かいので、一覧では粗く書いている（受け取れれば足りる）
assert<Accepts<Detail<"mmj-journey">["journey"], Journey>>();
