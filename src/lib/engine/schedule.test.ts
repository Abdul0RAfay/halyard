import { describe, expect, it } from "vitest";
import { mostRecentSlot, toCron, zonedTimeToUtc } from "./schedule";

const weekly = { kind: "weekly" as const, weekday: 1, hour: 8, minute: 0 };

describe("schedule slots", () => {
  it("converts Monday 08:00 in Karachi to 03:00 UTC", () => {
    const instant = zonedTimeToUtc({ year: 2026, month: 12, day: 14, hour: 8, minute: 0 }, "Asia/Karachi");
    expect(instant.toISOString()).toBe("2026-12-14T03:00:00.000Z");
  });

  it("uses one key for the same Monday slot and a new key the next week", () => {
    const during = mostRecentSlot(weekly, new Date("2026-12-14T03:10:00.000Z"), "Asia/Karachi");
    const later = mostRecentSlot(weekly, new Date("2026-12-14T03:40:00.000Z"), "Asia/Karachi");
    const before = mostRecentSlot(weekly, new Date("2026-12-14T02:30:00.000Z"), "Asia/Karachi");
    const nextWeek = mostRecentSlot(weekly, new Date("2026-12-21T03:10:00.000Z"), "Asia/Karachi");

    expect(during.key).toBe("cron:weekly:2026-12-14T08:00");
    expect(later.key).toBe(during.key);
    expect(before.key).toBe("cron:weekly:2026-12-07T08:00");
    expect(nextWeek.key).toBe("cron:weekly:2026-12-21T08:00");
    expect(toCron(weekly)).toBe("0 8 * * 1");
  });

  it("keeps a daily and an hourly slot stable inside the same window", () => {
    const daily = { kind: "daily" as const, weekday: 1, hour: 8, minute: 0 };
    const morning = mostRecentSlot(daily, new Date("2026-12-16T03:15:00.000Z"), "Asia/Karachi");
    const stillMorning = mostRecentSlot(daily, new Date("2026-12-16T10:00:00.000Z"), "Asia/Karachi");
    const tooEarly = mostRecentSlot(daily, new Date("2026-12-16T02:15:00.000Z"), "Asia/Karachi");
    expect(morning.key).toBe(stillMorning.key);
    expect(tooEarly.key).not.toBe(morning.key);

    const hourly = { kind: "hourly" as const, weekday: 1, hour: 0, minute: 0 };
    const first = mostRecentSlot(hourly, new Date("2026-12-16T03:10:00.000Z"), "Asia/Karachi");
    const sameHour = mostRecentSlot(hourly, new Date("2026-12-16T03:50:00.000Z"), "Asia/Karachi");
    const nextHour = mostRecentSlot(hourly, new Date("2026-12-16T04:05:00.000Z"), "Asia/Karachi");
    expect(first.key).toBe(sameHour.key);
    expect(nextHour.key).not.toBe(first.key);
  });
});
