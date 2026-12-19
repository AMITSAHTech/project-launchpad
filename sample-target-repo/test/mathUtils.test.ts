import { describe, it, expect } from "vitest";
import { isEven, classifyScore, add } from "../src/mathUtils.js";

describe("mathUtils", () => {
  it("isEven identifies even numbers", () => {
    expect(isEven(4)).toBe(true);
    expect(isEven(3)).toBe(false);
  });

  it("classifyScore maps scores to letter grades", () => {
    expect(classifyScore(95)).toBe("A");
    expect(classifyScore(85)).toBe("B");
    expect(classifyScore(75)).toBe("C");
    expect(classifyScore(65)).toBe("D");
    expect(classifyScore(50)).toBe("F");
  });

  it("add sums two numbers", () => {
    expect(add(2, 3)).toBe(5);
  });
});
