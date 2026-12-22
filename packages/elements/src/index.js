/**
 * 部品をまとめて登録する。
 *
 * ```html
 * <script src="/vendor/maplibre-gl/maplibre-gl.js"></script>
 * <script src="/vendor/pmtiles/pmtiles.js"></script>
 * <script type="module" src="/elements/index.js"></script>
 * ```
 *
 * **二重登録で落とさない。**同じページで 2 回読まれても、後勝ちにせず黙って通す。
 */
import { MmjChart } from "./mmj-chart.js";
import { MmjSlides } from "./mmj-slides.js";
import { MmjTimeline } from "./mmj-timeline.js";
import { MmjCircle } from "./mmj-circle.js";
import { MmjCluster } from "./mmj-cluster.js";
import { MmjFill } from "./mmj-fill.js";
import { MmjFloor } from "./mmj-floor.js";
import { MmjMap } from "./mmj-map.js";
import { MmjMarker } from "./mmj-marker.js";
import { MmjJourney } from "./mmj-journey.js";
import { MmjLines } from "./mmj-lines.js";
import { MmjNearby } from "./mmj-nearby.js";
import { MmjPoi } from "./mmj-poi.js";
import { MmjRaster } from "./mmj-raster.js";
import { MmjTrack } from "./mmj-track.js";
import { MmjTyphoon } from "./mmj-typhoon.js";
import { MmjRoute } from "./mmj-route.js";
import { MmjRouteEditor } from "./mmj-route-editor.js";

/**
 * @param {string} name
 * @param {CustomElementConstructor} constructor
 */
function define(name, constructor) {
  if (!customElements.get(name)) customElements.define(name, constructor);
}

define("mmj-map", MmjMap);
define("mmj-typhoon", MmjTyphoon);
define("mmj-marker", MmjMarker);
define("mmj-circle", MmjCircle);
define("mmj-nearby", MmjNearby);
define("mmj-journey", MmjJourney);
define("mmj-lines", MmjLines);
define("mmj-cluster", MmjCluster);
define("mmj-fill", MmjFill);
define("mmj-poi", MmjPoi);
define("mmj-raster", MmjRaster);
define("mmj-route", MmjRoute);
define("mmj-route-editor", MmjRouteEditor);
define("mmj-track", MmjTrack);
define("mmj-chart", MmjChart);
define("mmj-timeline", MmjTimeline);
define("mmj-slides", MmjSlides);
define("mmj-floor", MmjFloor);

export { MmjChart, MmjCircle, MmjCluster, MmjFill, MmjFloor, MmjJourney, MmjLines, MmjMap, MmjMarker, MmjNearby, MmjPoi, MmjRaster, MmjRoute, MmjRouteEditor, MmjSlides, MmjTimeline, MmjTrack, MmjTyphoon };
