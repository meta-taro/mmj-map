import { describe, expect, it } from "vitest";

import { isListener, shouldAssign, splitAttrs, toAttributeName, toAttributeValue } from "../src/props.js";

describe("toAttributeName", () => {
  it("turns camelCase attrs into the element's kebab-case attributes", () => {
    expect(toAttributeName("styleUrl")).toBe("style-url");
    expect(toAttributeName("popupHrefLabel")).toBe("popup-href-label");
    expect(toAttributeName("tiles")).toBe("tiles");
  });

  it("leaves names written in kebab-case in the template alone", () => {
    expect(toAttributeName("style-url")).toBe("style-url");
    expect(toAttributeName("aria-label")).toBe("aria-label");
  });
});

const handler = () => {};

describe("isListener", () => {
  it("recognises what Vue makes of @mmj-route-change and @click", () => {
    expect(isListener("onMmjRouteChange", handler)).toBe(true);
    expect(isListener("onClick", [handler, handler])).toBe(true);
  });

  it("does not treat an attribute that only starts with 'on' as a listener", () => {
    expect(isListener("one", handler)).toBe(false);
    expect(isListener("onMmjReady", "text")).toBe(false);
  });
});

describe("toAttributeValue", () => {
  it("drops false instead of letting Vue write fit=\"false\" (the element reads presence)", () => {
    expect(toAttributeValue(true)).toBe(true);
    expect(toAttributeValue(false)).toBeNull();
    expect(toAttributeValue(null)).toBeNull();
    expect(toAttributeValue(undefined)).toBeNull();
  });

  it("joins a [lng, lat] pair the way the element reads it", () => {
    expect(toAttributeValue([135.5, 34.69])).toBe("135.5,34.69");
    expect(toAttributeValue(13)).toBe("13");
    expect(toAttributeValue({ a: 1 })).toBe('{"a":1}');
  });
});

const onChange = () => {};

describe("splitAttrs", () => {
  it("separates attributes from values and passes listeners through for Vue to attach", () => {
    const split = splitAttrs(
      { from: "駅", fit: true, hidden: false, onMmjRouteChange: onChange, value: { type: "FeatureCollection" } },
      ["value"],
    );
    expect(split.attributes).toEqual({ "^from": "駅", "^fit": true, onMmjRouteChange: onChange });
    expect(split.properties).toEqual({ value: { type: "FeatureCollection" } });
  });

  it("does not pass a null value, so ref(null) does not wipe the route loaded from src", () => {
    expect(splitAttrs({ value: null }, ["value"]).properties).toEqual({});
  });

  it("hands class and style to Vue as they are", () => {
    const style = { height: "400px" };
    const split = splitAttrs({ style, class: ["map", { wide: true }] }, []);
    expect(split.attributes).toEqual({ style, class: ["map", { wide: true }] });
  });

  it("renames camelCase attributes written with v-bind", () => {
    expect(splitAttrs({ styleUrl: "/s.json", popupOpen: true }, []).attributes).toEqual({
      "^style-url": "/s.json",
      "^popup-open": true,
    });
  });
});

const first = () => 1;
const next = () => 2;

describe("shouldAssign", () => {
  const route = { type: "FeatureCollection", features: [] };

  it("does not reassign when the value did not change", () => {
    expect(shouldAssign(route, route, null)).toBe(false);
  });

  it("does not reassign what the element already holds (v-model round trip keeps the undo history)", () => {
    expect(shouldAssign(undefined, structuredClone(route), route)).toBe(false);
    expect(shouldAssign(undefined, JSON.stringify(route), route)).toBe(false);
  });

  it("assigns a new function even though functions cannot be compared as JSON (geocode closures)", () => {
    expect(shouldAssign(first, next, first)).toBe(true);
  });

  it("assigns a value that differs from what the element holds", () => {
    expect(shouldAssign(undefined, route, { type: "FeatureCollection", features: [{}] })).toBe(true);
    expect(shouldAssign(undefined, "{not json", route)).toBe(true);
  });
});

describe("attributes that share a name with a field of the element", () => {
  // Vue も、要素が同じ名前の口を持つと（<mmj-track> の speed・<mmj-map> の accent）属性ではなく口へ入れる。
  // 部品は属性を読むので、:speed="50" が効かず自動の速さになった（vue.html で確かめて見つけた）
  it("forces every attribute to be written as an attribute with Vue's ^ prefix", () => {
    expect(splitAttrs({ speed: 50, accent: "#f36", fit: true }, []).attributes).toEqual({
      "^speed": "50",
      "^accent": "#f36",
      "^fit": true,
    });
  });
});
