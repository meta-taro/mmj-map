# @mmj-map/vue

Vue 3 components for [`@mmj-map/elements`](https://www.npmjs.com/package/@mmj-map/elements):
a self-hosted web map with **no API key, no per-view billing and no tile server**.

This package is a thin wrapper. The map itself stays a set of Web Components; this package only
renames attributes and passes values to the elements. It works with Vue 3.3 and later, and you do not need to
set `isCustomElement` in your build config.

Live demo: <https://meta-taro.github.io/mmj-map/vue.html>

## Install

```sh
pnpm add @mmj-map/vue maplibre-gl pmtiles
```

`<mmj-map>` reads MapLibre and pmtiles from `window`, so load them once before the map renders:

```js
import * as maplibregl from "maplibre-gl";
import * as pmtiles from "pmtiles";
import "maplibre-gl/dist/maplibre-gl.css";

window.maplibregl = maplibregl;
window.pmtiles = pmtiles;
```

## Use

```vue
<script setup>
import { ref } from "vue";
import { MmjMap, MmjMarker, MmjRouteEditor } from "@mmj-map/vue";

const props = defineProps({ shops: Array });
const route = ref(null);
</script>

<template>
  <MmjMap
    tiles="https://tiles.example.com/japan.pmtiles"
    style-url="/styles/modern-dark.json"
    :center="[135.4985, 34.7015]"
    :zoom="15"
    style="height: 480px"
    @mmj-ready="(event) => console.log(event.detail.map)"
  >
    <MmjMarker v-for="shop in props.shops" :key="shop.id" :lnglat="shop.lnglat" :popup="shop.name" />
    <MmjRouteEditor v-model="route" from="Station exit A2" to="Shop" />
  </MmjMap>
</template>
```

- **Attributes**: write them in kebab-case (`style-url`) or bind them in camelCase (`:styleUrl`). `true` sets the attribute, `false` / `null` remove it (plain Vue would write `fit="false"`, which the element reads as on), and `[lng, lat]` becomes `"lng,lat"`
- **Events**: `@mmj-ready`, `@mmj-route-change` and the rest work as written
- **`v-model`**: `<MmjRouteEditor v-model="route">` gives you the drawn route as GeoJSON. Feeding it back does not reset the editor's undo history; the value is reassigned only when its content changes. `null` means "nothing yet" and is not passed to the editor (so a route loaded from `src` survives); to clear the line, assign an empty `{ type: "FeatureCollection", features: [] }`. `<MmjPoi :geocode>` is also passed as a property
- **Ref**: a template ref gives you `{ element, map }`. `map` is the MapLibre map once `@mmj-ready` has fired
- **SSR (Nuxt)**: the elements are registered on the client only (they extend `HTMLElement`)

Components: `MmjMap` `MmjMarker` `MmjCircle` `MmjCluster` `MmjFill` `MmjPoi` `MmjRaster` `MmjTyphoon` `MmjRoute` `MmjRouteEditor` `MmjNearby` `MmjJourney` `MmjLines` `MmjTrack` `MmjChart` `MmjTimeline` `MmjSlides` `MmjSlide`.
Every attribute and event is documented in the [elements reference](https://github.com/meta-taro/mmj-map/blob/develop/docs/elements/README.md).

## License

MIT. Map data © OpenStreetMap contributors (ODbL); keep the attribution visible.
