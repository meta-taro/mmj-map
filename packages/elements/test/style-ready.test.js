import { describe, expect, it } from "vitest";

import { whenStyleReady } from "../src/style-ready.js";

/** MapLibre の on / off と isStyleLoaded だけを真似る */
function fakeMap(loaded = false) {
  /** @type {{ type: string, fn: Function }[]} */
  const handlers = [];
  return {
    handlers,
    loaded,
    isStyleLoaded() {
      return this.loaded;
    },
    /** @param {string} type @param {Function} fn */
    on(type, fn) {
      handlers.push({ type, fn });
    },
    /** @param {string} type @param {Function} fn */
    off(type, fn) {
      const index = handlers.findIndex((h) => h.type === type && h.fn === fn);
      if (index !== -1) handlers.splice(index, 1);
    },
    /** @param {string} type */
    fire(type) {
      for (const h of handlers.slice()) if (h.type === type) h.fn({});
    },
  };
}

describe("whenStyleReady", () => {
  it("スタイルが読めていれば、その場で 1 回呼び、受け口を残さない", () => {
    const map = fakeMap(true);
    let calls = 0;
    whenStyleReady(map, () => calls++);
    expect(calls).toBe(1);
    expect(map.handlers).toHaveLength(0);
  });

  it("最初の読み込み中なら、load で呼ぶ", () => {
    const map = fakeMap(false);
    let calls = 0;
    whenStyleReady(map, () => calls++);
    expect(calls).toBe(0);
    map.loaded = true;
    map.fire("load");
    expect(calls).toBe(1);
  });

  it("読み込みのあとで足しても、idle で呼ぶ（load は二度と来ない）", () => {
    // タイルを取りに行っているあいだは isStyleLoaded() が false を返す
    const map = fakeMap(false);
    let calls = 0;
    whenStyleReady(map, () => calls++);
    map.fire("styledata"); // まだ読み終わっていない
    expect(calls).toBe(0);
    map.loaded = true;
    map.fire("idle");
    expect(calls).toBe(1);
  });

  it("styledata で読み終わっていれば、そこで呼ぶ", () => {
    const map = fakeMap(false);
    let calls = 0;
    whenStyleReady(map, () => calls++);
    map.loaded = true;
    map.fire("styledata");
    expect(calls).toBe(1);
  });

  it("出来事が何度来ても 1 回だけ呼び、呼んだあとは受け口を外す", () => {
    const map = fakeMap(false);
    let calls = 0;
    whenStyleReady(map, () => calls++);
    map.loaded = true;
    map.fire("styledata");
    map.fire("idle");
    map.fire("load");
    expect(calls).toBe(1);
    expect(map.handlers).toHaveLength(0);
  });

  it("取り消せば、あとで読み終わっても呼ばない", () => {
    const map = fakeMap(false);
    let calls = 0;
    const cancel = whenStyleReady(map, () => calls++);
    cancel();
    expect(map.handlers).toHaveLength(0);
    map.loaded = true;
    map.fire("idle");
    expect(calls).toBe(0);
  });
});
