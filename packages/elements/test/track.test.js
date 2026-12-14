import { describe, expect, it } from "vitest";

import {
  autoSpeed,
  formatClock,
  nextSpeed,
  positionAt,
  readTrack,
  speedAt,
  trackFromGeoJson,
  trackFromGpx,
  trackSpan,
  trailTo,
  TRACK_SPEEDS,
} from "../src/track.js";

/**
 * GPS ログ（時刻つきの点の並び）を、地図の上で再生するための決めごと。
 *
 * **ログは導入する側が渡す。**ここは読んで、ある時刻にどこに居たかを返すだけ。
 */

const M_PER_DEG_LAT = 111_195;
const lat0 = 35;
const lng0 = 135.5;
/** 東へ `east` m、北へ `north` m の点 */
const at = (/** @type {number} */ east, /** @type {number} */ north) =>
  /** @type {[number, number]} */ ([
    lng0 + east / (M_PER_DEG_LAT * Math.cos((lat0 * Math.PI) / 180)),
    lat0 + north / M_PER_DEG_LAT,
  ]);

const T0 = Date.parse("2026-12-14T09:00:00Z");
const iso = (/** @type {number} */ seconds) => new Date(T0 + seconds * 1000).toISOString();

/** 東へ 100m を 100 秒、北へ 100m を 50 秒 */
const LINE = {
  type: "Feature",
  properties: { coordTimes: [iso(0), iso(100), iso(150)] },
  geometry: { type: "LineString", coordinates: [at(0, 0), at(100, 0), at(100, 100)] },
};

describe("trackFromGeoJson", () => {
  it("線と coordTimes（GPX から変換したときの形）を読む", () => {
    const track = trackFromGeoJson(LINE);
    expect(track.coords).toHaveLength(3);
    expect(track.times).toEqual([T0, T0 + 100_000, T0 + 150_000]);
  });

  it("FeatureCollection の中の線も読む", () => {
    const track = trackFromGeoJson({ type: "FeatureCollection", features: [LINE] });
    expect(track.coords).toHaveLength(3);
  });

  it("times に数（ミリ秒）を書いたものも読む", () => {
    const track = trackFromGeoJson({ ...LINE, properties: { times: [T0, T0 + 1000, T0 + 2000] } });
    expect(track.times).toEqual([T0, T0 + 1000, T0 + 2000]);
  });

  it("区切られたログ（MultiLineString）は、つないで 1 本にする", () => {
    const track = trackFromGeoJson({
      type: "Feature",
      properties: { coordTimes: [[iso(0), iso(10)], [iso(60), iso(70)]] },
      geometry: { type: "MultiLineString", coordinates: [[at(0, 0), at(10, 0)], [at(50, 0), at(60, 0)]] },
    });
    expect(track.coords).toHaveLength(4);
    expect(track.times[2]).toBe(T0 + 60_000);
  });

  it("時刻つきの点の集まり（properties.time）も読み、時刻の順に並べる", () => {
    const track = trackFromGeoJson({
      type: "FeatureCollection",
      features: [
        { type: "Feature", properties: { time: iso(20) }, geometry: { type: "Point", coordinates: at(20, 0) } },
        { type: "Feature", properties: { time: iso(0) }, geometry: { type: "Point", coordinates: at(0, 0) } },
        { type: "Feature", properties: { time: iso(10) }, geometry: { type: "Point", coordinates: at(10, 0) } },
      ],
    });
    expect(track.times).toEqual([T0, T0 + 10_000, T0 + 20_000]);
    expect(track.coords[0]).toEqual(at(0, 0));
  });

  it("読めない時刻・座標の点は落とし、同じ時刻は先の 1 つだけ残す", () => {
    const track = trackFromGeoJson({
      type: "Feature",
      properties: { coordTimes: [iso(0), "きのう", iso(10), iso(10), iso(20)] },
      geometry: { type: "LineString", coordinates: [at(0, 0), at(5, 0), at(10, 0), at(99, 0), [Number.NaN, 0]] },
    });
    expect(track.times).toEqual([T0, T0 + 10_000]);
    expect(track.coords[1]).toEqual(at(10, 0));
  });

  it("時刻の無い線は、理由を言って断る", () => {
    expect(() => trackFromGeoJson({ ...LINE, properties: {} })).toThrow(/時刻/);
  });

  it("点が 1 つしか残らなければ断る（再生するものが無い）", () => {
    expect(() =>
      trackFromGeoJson({ ...LINE, properties: { coordTimes: [iso(0), "x", "y"] } }),
    ).toThrow(/2 つ以上/);
  });
});

const GPX = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="見本">
  <trk><name>朝の散歩</name><trkseg>
    <trkpt lat="35.0" lon="135.5"><ele>3</ele><time>${iso(0)}</time></trkpt>
    <trkpt lon="135.501" lat="35.0"><time>${iso(60)}</time></trkpt>
    <trkpt lat='35.001' lon='135.501'>
      <time>${iso(120)}</time>
    </trkpt>
    <trkpt lat="35.002" lon="135.501"/>
  </trkseg></trk>
</gpx>`;

describe("trackFromGpx", () => {
  it("trkpt の緯度・経度・時刻を読む（属性の順や引用符が違っても読む）", () => {
    const track = trackFromGpx(GPX);
    expect(track.coords).toEqual([[135.5, 35], [135.501, 35], [135.501, 35.001]]);
    expect(track.times).toEqual([T0, T0 + 60_000, T0 + 120_000]);
  });

  it("GPX でないものは断る", () => {
    expect(() => trackFromGpx("<html></html>")).toThrow(/trkpt/);
  });
});

describe("readTrack", () => {
  it("< で始まれば GPX、ほかは GeoJSON として読む", () => {
    expect(readTrack(GPX).coords).toHaveLength(3);
    expect(readTrack(JSON.stringify(LINE)).coords).toHaveLength(3);
  });

  it("どちらとしても読めなければ断る", () => {
    expect(() => readTrack("not json")).toThrow();
  });
});

describe("positionAt", () => {
  const track = trackFromGeoJson(LINE);

  it("点と点のあいだは、時刻の割合で位置を補う", () => {
    const here = positionAt(track, T0 + 50_000);
    expect(here.lngLat[0]).toBeCloseTo(at(50, 0)[0], 7);
    expect(here.index).toBe(0);
  });

  it("始まりより前は始まりに、終わりより後は終わりに居る", () => {
    expect(positionAt(track, T0 - 5000).lngLat).toEqual(at(0, 0));
    expect(positionAt(track, T0 + 999_000).lngLat).toEqual(at(100, 100));
  });
});

describe("trailTo", () => {
  const track = trackFromGeoJson(LINE);

  it("その時刻までに通った線を返す（最後は補った今の位置）", () => {
    const trail = trailTo(track, T0 + 125_000);
    expect(trail).toHaveLength(3);
    expect(trail[1]).toEqual(at(100, 0));
    expect(trail[2]?.[1]).toBeCloseTo(at(100, 50)[1], 7);
  });

  it("始まる前は、始まりの点だけ", () => {
    expect(trailTo(track, T0 - 1)).toEqual([at(0, 0)]);
  });
});

describe("speedAt", () => {
  const track = trackFromGeoJson(LINE);

  it("その時刻の速さを km/h で返す（1 m/s は 3.6 km/h）", () => {
    expect(speedAt(track, T0 + 50_000)).toBeCloseTo(3.6, 1);
    expect(speedAt(track, T0 + 140_000)).toBeCloseTo(7.2, 1);
  });

  it("終わったあとは 0", () => {
    expect(speedAt(track, T0 + 999_000)).toBe(0);
  });

  it("止まったまま GPS が揺れていても、歩いているようには見せない", () => {
    // 同じ所で、3 秒ごとに東西へ 4m ずつ揺れる（道のりでは 1 分に 80m ＝時速 4.8km に見える）
    const shaky = trackFromGeoJson({
      type: "Feature",
      properties: { times: Array.from({ length: 21 }, (_, i) => T0 + i * 3000) },
      geometry: { type: "LineString", coordinates: Array.from({ length: 21 }, (_, i) => at(i % 2 === 0 ? 0 : 4, 0)) },
    });
    expect(speedAt(shaky, T0 + 30_000)).toBeLessThan(1);
  });
});

describe("trackSpan", () => {
  it("始まり・終わりの時刻と、長さ・道のりを返す", () => {
    const span = trackSpan(trackFromGeoJson(LINE));
    expect(span.start).toBe(T0);
    expect(span.duration).toBe(150_000);
    expect(span.meters).toBeCloseTo(200, 0);
  });
});

describe("formatClock", () => {
  it("1 時間までは 分:秒、それより長ければ 時:分:秒", () => {
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(65_000)).toBe("1:05");
    expect(formatClock(3_725_000)).toBe("1:02:05");
  });

  it("負の値や数でないものは 0:00", () => {
    expect(formatClock(-5)).toBe("0:00");
    expect(formatClock(Number.NaN)).toBe("0:00");
  });
});

describe("autoSpeed / nextSpeed", () => {
  it("全体がおよそ 1 分で再生できる、切りのよい倍率を選ぶ", () => {
    expect(autoSpeed(60_000)).toBe(1);
    expect(autoSpeed(12 * 60_000)).toBe(20);
    expect(autoSpeed(3 * 3_600_000)).toBe(200);
  });

  it("用意した倍率の外へは出ない", () => {
    expect(autoSpeed(1000)).toBe(TRACK_SPEEDS[0]);
    expect(autoSpeed(1e12)).toBe(TRACK_SPEEDS.at(-1));
  });

  it("速く・遅くは、用意した倍率を 1 段ずつ動く（端で止まる）", () => {
    expect(nextSpeed(20, 1)).toBe(50);
    expect(nextSpeed(20, -1)).toBe(10);
    expect(nextSpeed(1, -1)).toBe(1);
    expect(nextSpeed(7, 1)).toBe(10);
  });
});
