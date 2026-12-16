import { pad } from "./fields";
import type { ScheduleKind, ScheduleSpec } from "./types";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export type CivilTime = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: number;
};

export function zonedParts(date: Date, timeZone: string): CivilTime {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
  });
  const parts: Record<string, string> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== "literal") parts[part.type] = part.value;
  }
  let hour = Number(parts.hour);
  const day = Number(parts.day);
  const month = Number(parts.month);
  const year = Number(parts.year);
  if (hour === 24) hour = 0;
  const weekday = WEEKDAY_INDEX[parts.weekday] ?? 0;
  return { year, month, day, hour, minute: Number(parts.minute), weekday };
}

export function zonedTimeToUtc(time: { year: number; month: number; day: number; hour: number; minute: number }, timeZone: string): Date {
  let utc = new Date(Date.UTC(time.year, time.month - 1, time.day, time.hour, time.minute, 0, 0));
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const seen = zonedParts(utc, timeZone);
    const wanted = Date.UTC(time.year, time.month - 1, time.day, time.hour, time.minute, 0, 0);
    const got = Date.UTC(seen.year, seen.month - 1, seen.day, seen.hour, seen.minute, 0, 0);
    const adjusted = new Date(utc.getTime() + (wanted - got));
    if (adjusted.getTime() === utc.getTime()) break;
    utc = adjusted;
  }
  return utc;
}

function shiftDays(time: { year: number; month: number; day: number }, days: number) {
  const shifted = new Date(Date.UTC(time.year, time.month - 1, time.day + days));
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

export function mostRecentSlot(spec: ScheduleSpec, now: Date, timeZone: string): { key: string; instant: Date } {
  const current = zonedParts(now, timeZone);

  if (spec.kind === "hourly") {
    let hour = current.hour;
    let day = { year: current.year, month: current.month, day: current.day };
    if (current.minute < spec.minute) {
      hour -= 1;
      if (hour < 0) {
        hour = 23;
        day = shiftDays(day, -1);
      }
    }
    const instant = zonedTimeToUtc({ ...day, hour, minute: spec.minute }, timeZone);
    return { key: slotKey("hourly", day, hour, spec.minute), instant };
  }

  if (spec.kind === "daily") {
    let day = { year: current.year, month: current.month, day: current.day };
    let instant = zonedTimeToUtc({ ...day, hour: spec.hour, minute: spec.minute }, timeZone);
    if (instant.getTime() > now.getTime()) {
      day = shiftDays(day, -1);
      instant = zonedTimeToUtc({ ...day, hour: spec.hour, minute: spec.minute }, timeZone);
    }
    return { key: slotKey("daily", day, spec.hour, spec.minute), instant };
  }

  let day = { year: current.year, month: current.month, day: current.day };
  const delta = (current.weekday - spec.weekday + 7) % 7;
  day = shiftDays(day, -delta);
  let instant = zonedTimeToUtc({ ...day, hour: spec.hour, minute: spec.minute }, timeZone);
  if (instant.getTime() > now.getTime()) {
    day = shiftDays(day, -7);
    instant = zonedTimeToUtc({ ...day, hour: spec.hour, minute: spec.minute }, timeZone);
  }
  return { key: slotKey("weekly", day, spec.hour, spec.minute), instant };
}

function slotKey(kind: ScheduleKind, day: { year: number; month: number; day: number }, hour: number, minute: number): string {
  return `cron:${kind}:${day.year}-${pad(day.month)}-${pad(day.day)}T${pad(hour)}:${pad(minute)}`;
}

export function scheduleLabel(spec: ScheduleSpec, timeZone?: string): string {
  const clock = `${pad(spec.hour)}:${pad(spec.minute)}`;
  const zone = timeZone ? `, ${timeZone}` : "";
  if (spec.kind === "hourly") return `Every hour at :${pad(spec.minute)}${zone}`;
  if (spec.kind === "daily") return `Daily at ${clock}${zone}`;
  return `${WEEKDAYS[spec.weekday] ?? "Monday"}s at ${clock}${zone}`;
}

export function toCron(spec: ScheduleSpec): string {
  if (spec.kind === "hourly") return `${spec.minute} * * * *`;
  if (spec.kind === "daily") return `${spec.minute} ${spec.hour} * * *`;
  return `${spec.minute} ${spec.hour} * * ${spec.weekday}`;
}

export function scheduleFromNodeData(data: Record<string, unknown> | undefined): ScheduleSpec | null {
  if (!data) return null;
  const kind = data.scheduleKind;
  if (kind !== "hourly" && kind !== "daily" && kind !== "weekly") return null;
  return {
    kind,
    minute: numberIn(data.minute, 0, 59, 0),
    hour: numberIn(data.hour, 0, 23, 8),
    weekday: numberIn(data.weekday, 0, 6, 1),
  };
}

function numberIn(value: unknown, min: number, max: number, fallback: number): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) return fallback;
  return parsed;
}
