import { describe, it, expect } from "vitest";
import { writeReportLine, summarize } from "../src/reportUtils.js";

describe("reportUtils", () => {
  it("writeReportLine appends a line", async () => {
    const lines: string[] = [];
    await writeReportLine(lines, "hello");
    expect(lines).toEqual(["hello"]);
  });

  it("summarize counts lines", () => {
    expect(summarize(["a", "b"])).toBe("2 line(s) recorded");
  });
});
