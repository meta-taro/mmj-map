/**
 * 部品（カスタム要素）を Vue の部品にする。**中身は部品のまま**で、ここは受け渡しだけ。
 *
 * Vue 3 はカスタム要素をそのまま描けるが、そのままでは 3 つ困る。
 * - `isCustomElement` を使う側のビルド設定に書かないと、警告が出る
 * - `:fit="false"` が `fit="false"` という属性になり、部品には「有効」と読まれる
 * - 部品が登録される前に描くと、`value` のような値が `[object Object]` の属性になる
 *
 * ここはその 3 つだけを埋める。出来事（`@mmj-ready`）は Vue がそのまま要素に付ける。
 */
import { defineComponent, h, onBeforeUnmount, onMounted, onUpdated, ref } from "vue";

import { shouldAssign, splitAttrs } from "./props.js";

/** @type {Promise<unknown> | null} */
let loading = null;

/**
 * 部品を登録する。**サーバーでは呼ばない**（`onMounted` の中だけ）——部品は `HTMLElement` を継ぐので、
 * サーバーで読むと落ちる（Nuxt などの SSR）。頁が `<script>` で先に読んでいれば何もしない。
 * @param {string} tagName
 */
function ensureDefined(tagName) {
  if (customElements.get(tagName) !== undefined || loading !== null) return;
  loading = import("@mmj-map/elements").catch((error) => {
    loading = null;
    console.error("[@mmj-map/vue] @mmj-map/elements を読めませんでした", error);
  });
}

/**
 * @typedef {object} Model `v-model` を受ける部品の決めごと
 * @property {string} property 部品の値の名前（`value`）
 * @property {string} event 値が変わったと知らせる出来事（`mmj-route-change`）
 * @property {(event: any) => unknown} read 出来事から値を取り出す
 */

/** @param {string} tagName */
function pascalCase(tagName) {
  return tagName
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
}

/**
 * @param {string} tagName 例: `"mmj-map"`
 * @param {{ properties?: readonly string[], model?: Model | null }} [options]
 *   `properties`: 属性ではなく値として渡す名前（例: `["value"]`）。
 *   `model`: `v-model` で受ける値
 */
export function createComponent(tagName, { properties = [], model = null } = {}) {
  return defineComponent({
    name: pascalCase(tagName),
    // **属性は自分で振り分ける。**Vue に任せると `false` が `"false"` の文字になる
    inheritAttrs: false,
    // `v-model` を受けない部品でも宣言だけはしておく（型を 1 つにするため。値は使わない）
    props: { modelValue: { type: null, default: undefined } },
    emits: ["update:modelValue"],
    setup(props, { attrs, slots, emit, expose }) {
      /** @type {import("vue").Ref<any>} */
      const element = ref(null);
      /** @type {Record<string, unknown>} */
      let pending = {};
      /** @type {Record<string, unknown>} */
      let assigned = {};

      const assign = () => {
        const node = element.value;
        if (node === null) return;
        for (const [name, value] of Object.entries(pending)) {
          if (shouldAssign(assigned[name], value, node[name])) node[name] = value;
        }
        assigned = pending;
      };

      // **登録を待ってから入れる。**登録前に入れると、要素そのものの値になって部品の口を隠す
      const schedule = () => {
        if (Object.keys(pending).length === 0) return;
        if (customElements.get(tagName) !== undefined) assign();
        else void customElements.whenDefined(tagName).then(assign);
      };

      /** @param {Event} event */
      const onModel = (event) => {
        if (model !== null) emit("update:modelValue", model.read(event));
      };

      onMounted(() => {
        ensureDefined(tagName);
        if (model !== null) element.value?.addEventListener(model.event, onModel);
        schedule();
      });
      onUpdated(schedule);
      onBeforeUnmount(() => {
        if (model !== null) element.value?.removeEventListener(model.event, onModel);
      });

      // `ref` で取ったときに、要素と MapLibre の地図に届くようにする
      expose({
        get element() {
          return element.value;
        },
        get map() {
          return element.value?.map;
        },
      });

      return () => {
        const split = splitAttrs(attrs, properties);
        // **`null` は「まだ無い」として入れない。**`v-model` の最初の値はふつう `ref(null)` で、
        // 入れると `src` で読んだ経路を空で上書きし、「1 つ戻す」の履歴も消してしまう
        pending =
          model !== null && props.modelValue !== undefined && props.modelValue !== null
            ? { ...split.properties, [model.property]: props.modelValue }
            : split.properties;
        return h(tagName, { ...split.attributes, ref: element }, slots.default?.());
      };
    },
  });
}
