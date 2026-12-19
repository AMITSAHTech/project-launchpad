// Deliberately seeded SonarQube findings for testing the Night Crew agent
// pipeline - see README.md in this folder for the full list and why each
// one is a safe first fix (no auth/payment/infra paths touched - see the
// Planner's risk filter in the main tech-debt-night-crew project).

// Seeded issue 1: redundant boolean logic. A real SonarQube TypeScript
// analyzer flags "return true/false from an if/else" as a code smell -
// the whole function can just be `return n % 2 === 0`.
export function isEven(n: number): boolean {
  if (n % 2 === 0) {
    return true;
  } else {
    return false;
  }
}

// Seeded issue 2: unnecessary nested if/else instead of early returns -
// a classic "reduce cognitive complexity" code smell.
export function classifyScore(score: number): string {
  let result: string;
  if (score >= 90) {
    result = "A";
  } else {
    if (score >= 80) {
      result = "B";
    } else {
      if (score >= 70) {
        result = "C";
      } else {
        if (score >= 60) {
          result = "D";
        } else {
          result = "F";
        }
      }
    }
  }
  return result;
}

export function add(a: number, b: number): number {
  return a + b;
}
