import { describe, it, expect } from "vitest";
import { buildJsonHeaders, isJsonResponse, describeContentType } from "../src/stringUtils.js";

describe("stringUtils", () => {
  it("buildJsonHeaders returns JSON headers", () => {
    expect(buildJsonHeaders()).toEqual({
      Accept: "application/json",
      "Content-Type": "application/json",
    });
  });

  it("isJsonResponse detects JSON content types", () => {
    expect(isJsonResponse("application/json")).toBe(true);
    expect(isJsonResponse("text/html")).toBe(false);
  });

  it("describeContentType labels JSON vs unknown", () => {
    expect(describeContentType("application/json")).toBe("JSON payload");
    expect(describeContentType("text/html")).toBe("unknown payload");
  });
});
