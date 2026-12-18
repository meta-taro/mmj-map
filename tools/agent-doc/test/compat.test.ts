import { describe, expect, it } from "vitest";

import type { ApiManifest } from "../src/api.js";
import { breakingChanges, surfaceOf, type Surface } from "../src/compat.js";

const manifest: ApiManifest = {
  elements: {
    "mmj-track": { class: "MmjTrack", properties: ["playing"], methods: ["seek", "play"], events: ["mmj-time"] },
  },
  events: {
    "mmj-time": { description: "時刻が進んだ", detail: { time: "number", playing: "boolean" } },
  },
  modules: { "@mmj-map/elements": ["MmjTrack", "MmjMap"] },
};

const released = (): Surface => surfaceOf("0.20.0", ["speed", "src"], manifest);

describe("surfaceOf", () => {
  it("並びを揃え、説明の文は持たない", () => {
    expect(released()).toEqual({
      version: "0.20.0",
      attributes: ["speed", "src"],
      elements: { "mmj-track": { properties: ["playing"], methods: ["play", "seek"], events: ["mmj-time"] } },
      events: { "mmj-time": { time: "number", playing: "boolean" } },
      modules: { "@mmj-map/elements": ["MmjMap", "MmjTrack"] },
    });
  });
});

describe("breakingChanges", () => {
  it("同じなら何も言わない", () => {
    expect(breakingChanges(released(), released())).toEqual([]);
  });

  it("足しただけなら壊していない", () => {
    const now: Surface = {
      ...released(),
      attributes: ["loop", "speed", "src"],
      elements: {
        "mmj-track": { properties: ["playing", "time"], methods: ["play", "seek", "stop"], events: ["mmj-end", "mmj-time"] },
        "mmj-chart": { properties: [], methods: [], events: [] },
      },
      events: { "mmj-time": { time: "number", playing: "boolean", rate: "number" }, "mmj-end": {} },
      modules: { "@mmj-map/elements": ["MmjChart", "MmjMap", "MmjTrack"], "@mmj-map/elements/chart": ["bars"] },
    };
    expect(breakingChanges(released(), now)).toEqual([]);
  });

  it("消した属性・取り出し口・関数・出来事を挙げる", () => {
    const now: Surface = {
      ...released(),
      attributes: ["src"],
      elements: { "mmj-track": { properties: [], methods: ["play"], events: [] } },
      events: {},
    };
    expect(breakingChanges(released(), now)).toEqual([
      "属性 speed が消えました",
      "mmj-track の取り出し口 playing が消えました",
      "mmj-track の関数 seek() が消えました",
      "mmj-track が出来事 mmj-time を出さなくなりました",
      "出来事 mmj-time が消えました",
    ]);
  });

  it("detail の鍵が消えた・型が変わったら壊している", () => {
    const now: Surface = { ...released(), events: { "mmj-time": { time: "string" } } };
    expect(breakingChanges(released(), now)).toEqual([
      "出来事 mmj-time の detail.time の型が number から string に変わりました",
      "出来事 mmj-time の detail.playing が消えました",
    ]);
  });

  it("部品・入口・書き出す名前が消えたら壊している", () => {
    const now: Surface = { ...released(), elements: {}, modules: { "@mmj-map/elements": ["MmjMap"] } };
    expect(breakingChanges(released(), now)).toEqual(["部品 mmj-track が消えました", "@mmj-map/elements が MmjTrack を書き出さなくなりました"]);
    expect(breakingChanges(released(), { ...released(), modules: {} })).toEqual(["入口 @mmj-map/elements が消えました"]);
  });
});
