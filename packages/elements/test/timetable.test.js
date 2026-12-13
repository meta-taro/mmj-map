import { describe, expect, it } from "vitest";

import { buildTimetable, nextDepartures } from "../src/timetable.js";

/** 見本の時刻表（値は架空） */
const STOP = {
  timetable: [
    { label: "京都駅前 ゆき", day: "平日", times: ["06:05", "06:20", "7:02", "07:35", "10:32", "23:10"] },
    { label: "京都駅前 ゆき", day: "土休日", times: "06:30, 07:30\n08:30" },
    { label: "銀閣寺道 ゆき", times: ["09:00", "25:00", "とても早く", "09:30"] },
  ],
};

describe("buildTimetable", () => {
  it("groups the departures by hour, like the board at a bus stop", () => {
    const [weekday] = buildTimetable(STOP, "timetable");
    expect(weekday).toMatchObject({ label: "京都駅前 ゆき", day: "平日" });
    expect(weekday?.hours).toEqual([
      { hour: 6, minutes: ["05", "20"] },
      { hour: 7, minutes: ["02", "35"] },
      { hour: 10, minutes: ["32"] },
      { hour: 23, minutes: ["10"] },
    ]);
  });

  it("accepts times written as one string, split by commas or new lines", () => {
    const holiday = buildTimetable(STOP, "timetable")[1];
    expect(holiday?.hours.map((h) => h.hour)).toEqual([6, 7, 8]);
  });

  it("drops times it cannot read instead of guessing", () => {
    const other = buildTimetable(STOP, "timetable")[2];
    expect(other?.hours).toEqual([{ hour: 9, minutes: ["00", "30"] }]);
    expect(other?.day).toBeUndefined();
  });

  it("sorts the times even when the page did not", () => {
    const [table] = buildTimetable({ t: [{ label: "A", times: ["10:30", "08:15", "10:05"] }] }, "t");
    expect(table?.hours).toEqual([
      { hour: 8, minutes: ["15"] },
      { hour: 10, minutes: ["05", "30"] },
    ]);
  });

  it("is empty when the key is not given or the value is not a list (does not guess)", () => {
    expect(buildTimetable(STOP, null)).toEqual([]);
    expect(buildTimetable({ timetable: "06:00" }, "timetable")).toEqual([]);
    expect(buildTimetable(/** @type {any} */ (null), "timetable")).toEqual([]);
  });

  it("drops a table with no readable time, or no label", () => {
    expect(buildTimetable({ t: [{ label: "A", times: ["x"] }, { times: ["10:00"] }] }, "t")).toEqual([]);
  });
});

describe("nextDepartures", () => {
  const [weekday] = buildTimetable(STOP, "timetable");

  it("gives the next buses from the time it is now, with how many minutes until each", () => {
    expect(nextDepartures(/** @type {any} */ (weekday), { hour: 7, minute: 10 }, 2)).toEqual([
      { time: "07:35", inMinutes: 25 },
      { time: "10:32", inMinutes: 202 },
    ]);
  });

  it("counts a bus leaving this very minute as the next one", () => {
    expect(nextDepartures(/** @type {any} */ (weekday), { hour: 6, minute: 20 }, 1)).toEqual([{ time: "06:20", inMinutes: 0 }]);
  });

  it("returns nothing after the last bus (does not roll over to tomorrow's first)", () => {
    expect(nextDepartures(/** @type {any} */ (weekday), { hour: 23, minute: 30 }, 3)).toEqual([]);
  });
});
