/**
 * 型。**よく使う属性と出来事だけを名前で書き、残りは素通しにする**
 * （部品に属性を足した日に、型だけが遅れて書けなくならないように）。
 * テンプレートでは `style-url` のように kebab-case でも、`:styleUrl` でも書ける。
 */
import type { DefineComponent } from "vue";

type Attr = string | number | boolean | readonly (string | number)[] | null | undefined;
import type { MmjEventDetail } from "@mmj-map/elements";

/** 部品の出来事を受ける関数。`detail` の型は `@mmj-map/elements` の一覧（`api.json`）から引く */
type Handler<Name extends keyof MmjEventDetail> = (event: CustomEvent<MmjEventDetail[Name]>) => void;

interface Common {
  /** 名前で書いていない属性・出来事（`onMmjVisible` など）も渡せる */
  [attributeOrEvent: string]: unknown;
}

export interface MmjMapProps extends Common {
  tiles?: string;
  styleUrl?: string;
  /** `[経度, 緯度]` か `"135.50,34.69"` */
  center?: Attr;
  zoom?: number | string;
  pitch?: number | string;
  hash?: boolean;
  accent?: string;
  paletteUrl?: string;
  lang?: string;
  /** 鉄道を事業者の路線色で描く */
  railColors?: boolean;
  locate?: boolean;
  fullscreen?: boolean;
  /** 地図ができた。`event.detail.map` は MapLibre の地図 */
  onMmjReady?: Handler<"mmj-ready">;
  onMmjError?: Handler<"mmj-error">;
}

export interface MmjMarkerProps extends Common {
  lnglat?: Attr;
  popup?: string;
  popupBody?: string;
  popupHref?: string;
  popupOpen?: boolean;
  color?: string;
  image?: string;
  draggable?: boolean;
  onMmjMarkerMove?: Handler<"mmj-marker-move">;
}

export interface MmjRouteProps extends Common {
  src?: string;
  fit?: boolean;
  steps?: boolean;
  landmarks?: boolean;
  ends?: boolean;
  summary?: boolean;
  color?: string;
  stepKey?: string;
  /** 「現在地で案内」の釦。文字なら置く隅（既定 bottom-left）。位置はどこにも送らない */
  locate?: boolean | "top-left" | "top-right" | "bottom-left" | "bottom-right";
  onMmjRouteReady?: Handler<"mmj-route-ready">;
  onMmjRouteLocate?: Handler<"mmj-route-locate">;
}

/** `mmj-route-locate` の `detail`（`@mmj-map/elements` の型をそのまま使う） */
export type RouteLocate = MmjEventDetail["mmj-route-locate"];

/** `mmj-route-change` の `detail`（`@mmj-map/elements` の型をそのまま使う） */
export type RouteChange = MmjEventDetail["mmj-route-change"];

export interface MmjRouteEditorProps extends Common {
  from?: string;
  to?: string;
  src?: string;
  fit?: boolean;
  color?: string;
  stepKey?: string;
  /**
   * `v-model` の値（GeoJSON の物か、その文字）。**中身が変わったときだけ**部品へ入れ直す。
   * 受け取った `geojson` がそのまま戻ってきても、「1 つ戻す」の履歴は消えない
   */
  modelValue?: unknown;
  /** `v-model` を使わないときの値。意味は `modelValue` と同じ */
  value?: unknown;
  onMmjRouteChange?: Handler<"mmj-route-change">;
  "onUpdate:modelValue"?: (geojson: unknown) => void;
}

export interface MmjClusterProps extends Common {
  src?: string;
  onMmjClusterPoint?: Handler<"mmj-cluster-point">;
}

export interface MmjPoiProps extends Common {
  src?: string;
  /** 住所から位置を引く関数など（属性ではなく値で渡す） */
  geocode?: unknown;
  onMmjPoiClick?: Handler<"mmj-poi-click">;
}

/** `ref` で取ったときに見えるもの */
export interface Exposed {
  /** 部品の要素そのもの */
  readonly element: (HTMLElement & { [member: string]: any }) | null;
  /** `<MmjMap>` なら MapLibre の地図（`mmj-ready` のあと） */
  readonly map: any;
}

export interface MmjNearbyProps extends Common {
  center?: Attr;
  radius?: Attr;
  kinds?: Attr;
  limit?: Attr;
  onMmjNearby?: Handler<"mmj-nearby">;
}

export interface MmjJourneyProps extends Common {
  src?: string;
  /** 行程の表を出す場所（CSS セレクタ） */
  panel?: string;
  onMmjJourney?: Handler<"mmj-journey">;
}

export interface MmjLinesProps extends Common {
  src?: string;
  onMmjLinesClick?: Handler<"mmj-lines-click">;
}

/** `mmj-track-time` の `detail`（`@mmj-map/elements` の型をそのまま使う） */
export type TrackTime = MmjEventDetail["mmj-track-time"];

export interface MmjTrackProps extends Common {
  /** GPX か、時刻つきの GeoJSON の URL */
  src?: string;
  speed?: Attr;
  fit?: boolean;
  follow?: boolean;
  autoplay?: boolean;
  loop?: boolean;
  onMmjTrackReady?: Handler<"mmj-track-ready">;
  onMmjTrackTime?: Handler<"mmj-track-time">;
}

/** `mmj-floor-route` の `detail`（`@mmj-map/elements` の型をそのまま使う） */
export type FloorRoute = MmjEventDetail["mmj-floor-route"];

export interface MmjFloorProps extends Common {
  /** 道の網（JSON）の URL */
  src?: string;
  /** 出発の点の id（入口） */
  from?: string;
  /** 行き先の点の id（お店） */
  to?: string;
  /** 段差なし（階段とエスカレーターを通らない） */
  stepFree?: boolean;
  theme?: "light" | "dark";
  image?: string;
  imageDark?: string;
  onMmjFloorRoute?: Handler<"mmj-floor-route">;
}

type Component<P> = DefineComponent<P, Exposed>;

export declare const MmjMap: Component<MmjMapProps>;
export declare const MmjMarker: Component<MmjMarkerProps>;
export declare const MmjCircle: Component<Common>;
export declare const MmjCluster: Component<MmjClusterProps>;
export declare const MmjFill: Component<Common>;
export declare const MmjPoi: Component<MmjPoiProps>;
export declare const MmjRaster: Component<Common>;
export declare const MmjTyphoon: Component<Common>;
export declare const MmjRoute: Component<MmjRouteProps>;
export declare const MmjNearby: Component<MmjNearbyProps>;
export declare const MmjJourney: Component<MmjJourneyProps>;
export declare const MmjLines: Component<MmjLinesProps>;
export declare const MmjTrack: Component<MmjTrackProps>;
export declare const MmjChart: Component<Common>;
export declare const MmjTimeline: Component<Common>;
export declare const MmjSlides: Component<Common>;
export declare const MmjSlide: Component<Common>;
export declare const MmjRouteEditor: Component<MmjRouteEditorProps>;
export declare const MmjFloor: Component<MmjFloorProps>;

export interface Model {
  property: string;
  event: string;
  read: (event: any) => unknown;
}

export declare function createComponent(
  tagName: string,
  options?: { properties?: readonly string[]; model?: Model | null },
): Component<Common>;
