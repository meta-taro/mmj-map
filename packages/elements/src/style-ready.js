/**
 * 地図のスタイルが読めてから、1 回だけ `run` を呼ぶ。部品が層を足す前の待ち方を 1 か所にまとめたもの。
 *
 * **`once("load")` だけでは取りこぼす**（Issue #12）。`load` は最初の 1 回しか来ないのに、
 * 読み込みのあとでも、タイルを取りに行っているあいだは `isStyleLoaded()` が `false` を返す。
 * そこで部品を足すと、二度と来ない `load` を待ち続け、層が 1 枚も入らない。
 * `styledata` と `idle` でも確かめれば、読み込みの前でもあとでも拾える
 * （`idle` はタイルが落ち着いてから必ず来る）。
 *
 * @param {{ isStyleLoaded: () => boolean | void, on: (type: string, fn: Function) => unknown, off: (type: string, fn: Function) => unknown }} map
 * @param {() => void} run
 * @returns {() => void} 待つのをやめる。呼んだあとや 2 回目は何も起きない
 */
export function whenStyleReady(map, run) {
  if (map.isStyleLoaded()) {
    run();
    return () => {};
  }

  const events = ["load", "styledata", "idle"];
  let waiting = true;
  const stop = () => {
    if (!waiting) return;
    waiting = false;
    for (const type of events) map.off(type, check);
  };
  function check() {
    if (!waiting || !map.isStyleLoaded()) return;
    stop();
    run();
  }
  for (const type of events) map.on(type, check);
  return stop;
}
