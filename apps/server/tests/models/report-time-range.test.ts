import { describe, expect, it } from "vitest";
import Report from "../../src/models/report";
import type { timeRange } from "../../src/lib/ai-service/report.gen";

// The time_range column is untyped JSON at runtime, so tests exercise shapes
// that cannot exist in the TypeScript union but do exist in migrated rows.
const asTimeRange = (v: unknown) => v as timeRange;
const isValidIso = (s: string) => !Number.isNaN(Date.parse(s));

describe("Report.resolveTimeRange", () => {
  it("passes Fixed ranges through unchanged", () => {
    expect(
      Report.resolveTimeRange(
        asTimeRange({
          type: "Fixed",
          startAt: "2026-01-01T00:00:00.000Z",
          endAt: "2026-02-01T00:00:00.000Z",
        }),
      ),
    ).toEqual({
      startAt: "2026-01-01T00:00:00.000Z",
      endAt: "2026-02-01T00:00:00.000Z",
    });
  });

  it("resolves Rolling ranges into a window ending now", () => {
    const r = Report.resolveTimeRange(asTimeRange({ type: "Rolling", windowDays: 7 }));
    expect(isValidIso(r.startAt)).toBe(true);
    expect(isValidIso(r.endAt)).toBe(true);
    const spanDays = (Date.parse(r.endAt) - Date.parse(r.startAt)) / 86_400_000;
    expect(spanDays).toBeGreaterThanOrEqual(6.9);
    expect(spanDays).toBeLessThan(7.1);
  });

  it("degrades legacy fork rows typed AllTime to all time instead of crashing", () => {
    // Regression: rows migrated from the fork line carry {"type":"AllTime"},
    // which is outside the timeRange union. resolveTimeRange used to fall into
    // the Rolling branch with windowDays === undefined and throw
    // RangeError: Invalid time value, 500-ing the report detail view.
    const r = Report.resolveTimeRange(asTimeRange({ type: "AllTime" }));
    expect(r.startAt).toBe(new Date(0).toISOString());
    expect(isValidIso(r.endAt)).toBe(true);
  });

  it("degrades malformed Rolling ranges (missing windowDays) to all time", () => {
    const r = Report.resolveTimeRange(asTimeRange({ type: "Rolling" }));
    expect(r.startAt).toBe(new Date(0).toISOString());
    expect(isValidIso(r.endAt)).toBe(true);
  });

  it("degrades non-finite windowDays to all time", () => {
    const r = Report.resolveTimeRange(
      asTimeRange({ type: "Rolling", windowDays: Number.NaN }),
    );
    expect(r.startAt).toBe(new Date(0).toISOString());
    expect(isValidIso(r.endAt)).toBe(true);
  });
});
