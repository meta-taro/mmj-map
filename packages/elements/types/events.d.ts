/**
 * 部品が出す出来事の型。**生成物です。手で書かないでください**
 * （`packages/elements/api.json` から `pnpm agent-doc:build` で作ります）。
 */
import type { MmjMap } from "./mmj-map.js";
import type { MmjMarker } from "./mmj-marker.js";
import type { MmjPoi } from "./mmj-poi.js";
import type { MmjCluster } from "./mmj-cluster.js";
import type { MmjRoute } from "./mmj-route.js";
import type { MmjRouteEditor } from "./mmj-route-editor.js";
import type { MmjCircle } from "./mmj-circle.js";
import type { MmjNearby } from "./mmj-nearby.js";
import type { MmjJourney } from "./mmj-journey.js";
import type { MmjLines } from "./mmj-lines.js";
import type { MmjRaster } from "./mmj-raster.js";
import type { MmjFill } from "./mmj-fill.js";
import type { MmjTyphoon } from "./mmj-typhoon.js";
import type { MmjTrack } from "./mmj-track.js";
import type { MmjChart } from "./mmj-chart.js";
import type { MmjTimeline } from "./mmj-timeline.js";
import type { MmjSlides } from "./mmj-slides.js";
import type { MmjFloor } from "./mmj-floor.js";

/** 出来事の名前と、その `detail` の形 */
export interface MmjEventDetail {
  /** 地図が使えるようになった。detail.map は MapLibre の Map（地図の外へは上がらない。地図で受ける） */
  "mmj-ready": {
    map: any;
  };
  /** 地図を作れなかった */
  "mmj-error": {
    message: string;
  };
  /** ピンを動かし終えた・元へ戻した */
  "mmj-marker-move": {
    lng: number;
    lat: number;
    lngLat: [number, number];
    moved: number;
    origin: [number, number];
    reset: boolean;
    id: string | null;
  };
  /** 検索窓で Enter を押した */
  "mmj-poi-search": {
    query: string;
    via: "name" | "geocode" | "none";
    id?: string;
    lngLat?: [number, number];
  };
  /** 地図の範囲に入っている点が変わった */
  "mmj-visible": {
    ids: string[];
    total: number;
    source: string | null;
    drawn?: boolean;
  };
  /** 点が押された */
  "mmj-poi-click": {
    properties: Record<string, unknown>;
    lngLat: [number, number];
  };
  /** カードが開いた（押した・送った・URL から戻した、すべて） */
  "mmj-card-open": {
    properties: Record<string, unknown>;
    lngLat: [number, number];
    index: number;
    total: number;
    id: string | null;
  };
  /** カードを ‹ › で送った */
  "mmj-card-step": {
    delta: 1 | -1;
    index: number;
    total: number;
  };
  /** まとまっていない点が押された */
  "mmj-cluster-point": {
    properties: Record<string, unknown>;
    lngLat: [number, number];
  };
  /** 経路と案内を置き終えた */
  "mmj-route-ready": {
    steps: number;
    landmarks: number;
    meters: number;
    minutes: number;
  };
  /** 現在地を測った */
  "mmj-route-locate": {
    onRoute: boolean;
    arrived: boolean;
    offset: number;
    remaining: number;
    next: { meters: number, text: string, image: string | null, kind: "start" | "corner" | "end" } | null;
    shown: [number, number];
    accuracy: number;
  };
  /** 引いている経路が変わった（読み終えたときも 1 回） */
  "mmj-route-change": {
    geojson: { type: "FeatureCollection", features: unknown[] };
    text: string;
    meters: number;
    minutes: number;
    points: number;
    steps: number;
    issues: { kind: "line" | "words" | "image" | "bearing" | "width", message: string, count?: number }[];
    reason: "load" | "line" | "step" | "move" | "words" | "remove" | "undo" | "clear" | "set" | "names";
  };
  /** 周りの店を拾い終えた */
  "mmj-nearby": {
    places: { name: string, kind: string, lngLat: [number, number], distance: number }[];
    total: number;
    attribution: string;
    tiles: number;
    missing: number;
  };
  /** 行程を読み終えた */
  "mmj-journey": {
    journey: { title: string, legs: unknown[] };
    issues: string[];
  };
  /** 路線の線が押された */
  "mmj-lines-click": {
    properties: Record<string, unknown>;
  };
  /** 重ねた絵を送った */
  "mmj-raster-frame": {
    index: number;
    label: string;
  };
  /** 重ねる絵を読み終えた */
  "mmj-raster-ready": {
    frames: number;
  };
  /** 台風の進路を読み終えた */
  "mmj-typhoon-ready": {
    frames: number;
  };
  /** 台風の時点を送った */
  "mmj-typhoon-frame": {
    index: number;
    label: string;
    pressure: number | null;
  };
  /** GPS ログを読み終えた */
  "mmj-track-ready": {
    start: number;
    end: number;
    duration: number;
    meters: number;
    points: number;
  };
  /** 再生の時刻が進んだ・飛んだ */
  "mmj-track-time": {
    time: number;
    elapsed: number;
    lngLat: [number, number];
    kmh: number;
    playing: boolean;
  };
  /** 時点が変わった */
  "mmj-time": {
    time: string;
    playing: boolean;
  };
  /** スライドを送った */
  "mmj-slide": {
    index: number;
    heading: string;
  };
  /** 館内の道を引き直した。found が false なら、その組み合わせでは道が無い（段差なしでは行けないなど） */
  "mmj-floor-route": {
    from: string | null;
    to: string | null;
    stepFree: boolean;
    found: boolean;
  };
}

/** 出来事そのもの。`(event: MmjEvent<"mmj-time">) => …` のように使う */
export type MmjEvent<Name extends keyof MmjEventDetail> = CustomEvent<MmjEventDetail[Name]>;

declare global {
  /** 部品の出来事。要素から出て、地図と `document` まで上がる */
  interface MmjEvents {
    "mmj-ready": CustomEvent<MmjEventDetail["mmj-ready"]>;
    "mmj-error": CustomEvent<MmjEventDetail["mmj-error"]>;
    "mmj-marker-move": CustomEvent<MmjEventDetail["mmj-marker-move"]>;
    "mmj-poi-search": CustomEvent<MmjEventDetail["mmj-poi-search"]>;
    "mmj-visible": CustomEvent<MmjEventDetail["mmj-visible"]>;
    "mmj-poi-click": CustomEvent<MmjEventDetail["mmj-poi-click"]>;
    "mmj-card-open": CustomEvent<MmjEventDetail["mmj-card-open"]>;
    "mmj-card-step": CustomEvent<MmjEventDetail["mmj-card-step"]>;
    "mmj-cluster-point": CustomEvent<MmjEventDetail["mmj-cluster-point"]>;
    "mmj-route-ready": CustomEvent<MmjEventDetail["mmj-route-ready"]>;
    "mmj-route-locate": CustomEvent<MmjEventDetail["mmj-route-locate"]>;
    "mmj-route-change": CustomEvent<MmjEventDetail["mmj-route-change"]>;
    "mmj-nearby": CustomEvent<MmjEventDetail["mmj-nearby"]>;
    "mmj-journey": CustomEvent<MmjEventDetail["mmj-journey"]>;
    "mmj-lines-click": CustomEvent<MmjEventDetail["mmj-lines-click"]>;
    "mmj-raster-frame": CustomEvent<MmjEventDetail["mmj-raster-frame"]>;
    "mmj-raster-ready": CustomEvent<MmjEventDetail["mmj-raster-ready"]>;
    "mmj-typhoon-ready": CustomEvent<MmjEventDetail["mmj-typhoon-ready"]>;
    "mmj-typhoon-frame": CustomEvent<MmjEventDetail["mmj-typhoon-frame"]>;
    "mmj-track-ready": CustomEvent<MmjEventDetail["mmj-track-ready"]>;
    "mmj-track-time": CustomEvent<MmjEventDetail["mmj-track-time"]>;
    "mmj-time": CustomEvent<MmjEventDetail["mmj-time"]>;
    "mmj-slide": CustomEvent<MmjEventDetail["mmj-slide"]>;
    "mmj-floor-route": CustomEvent<MmjEventDetail["mmj-floor-route"]>;
  }
  interface HTMLElementEventMap extends MmjEvents {}
  interface DocumentEventMap extends MmjEvents {}
  interface HTMLElementTagNameMap {
    "mmj-map": MmjMap;
    "mmj-marker": MmjMarker;
    "mmj-poi": MmjPoi;
    "mmj-cluster": MmjCluster;
    "mmj-route": MmjRoute;
    "mmj-route-editor": MmjRouteEditor;
    "mmj-circle": MmjCircle;
    "mmj-nearby": MmjNearby;
    "mmj-journey": MmjJourney;
    "mmj-lines": MmjLines;
    "mmj-raster": MmjRaster;
    "mmj-fill": MmjFill;
    "mmj-typhoon": MmjTyphoon;
    "mmj-track": MmjTrack;
    "mmj-chart": MmjChart;
    "mmj-timeline": MmjTimeline;
    "mmj-slides": MmjSlides;
    "mmj-floor": MmjFloor;
  }
}
