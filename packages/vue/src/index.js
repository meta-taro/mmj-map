/**
 * `@mmj-map/elements` の部品を、Vue 3 から使う形にしたもの。
 *
 * ```vue
 * <script setup>
 * import { MmjMap, MmjMarker } from "@mmj-map/vue";
 * </script>
 *
 * <template>
 *   <MmjMap tiles="/japan.pmtiles" style-url="/styles/modern-dark.json" :center="[135.5, 34.69]" :zoom="13"
 *           style="height: 400px" @mmj-ready="(e) => console.log(e.detail.map)">
 *     <MmjMarker v-for="s in shops" :key="s.id" :lnglat="s.lnglat" :popup="s.name" />
 *   </MmjMap>
 * </template>
 * ```
 *
 * **本体は書き直さない。**部品はカスタム要素のままで、ここは名前の書き換えと受け渡しだけ
 * （フレームワークごとに本体を書くと、実装がずれていく）。
 */
import { createComponent } from "./create.js";

export const MmjMap = createComponent("mmj-map");
export const MmjMarker = createComponent("mmj-marker");
export const MmjCircle = createComponent("mmj-circle");
export const MmjCluster = createComponent("mmj-cluster");
export const MmjFill = createComponent("mmj-fill");
export const MmjPoi = createComponent("mmj-poi", { properties: ["geocode"] });
export const MmjRaster = createComponent("mmj-raster");
export const MmjTyphoon = createComponent("mmj-typhoon");
export const MmjRoute = createComponent("mmj-route");
export const MmjNearby = createComponent("mmj-nearby");
export const MmjJourney = createComponent("mmj-journey");
export const MmjLines = createComponent("mmj-lines");
export const MmjTrack = createComponent("mmj-track");
export const MmjChart = createComponent("mmj-chart");
export const MmjTimeline = createComponent("mmj-timeline");
export const MmjSlides = createComponent("mmj-slides");
/** 1 枚のスライド（`<mmj-slides>` の中に置く書き方の入れ物） */
export const MmjSlide = createComponent("mmj-slide");
/** `v-model` で、引いた線（GeoJSON）を受け取り、戻せる */
export const MmjRouteEditor = createComponent("mmj-route-editor", {
  properties: ["value"],
  model: { property: "value", event: "mmj-route-change", read: (event) => event.detail.geojson },
});

/** 施設の中の道順（地図の外に置く。`<MmjMap>` の中には入れない） */
export const MmjFloor = createComponent("mmj-floor");

export { createComponent };
