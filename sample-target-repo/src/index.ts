import { isEven, classifyScore, add } from "./mathUtils.js";
import { buildJsonHeaders, isJsonResponse, describeContentType } from "./stringUtils.js";
import { writeReportLine, summarize } from "./reportUtils.js";

// Minimal runnable entry point so this is a real sample app, not just a
// pile of test fixtures - exactly what Phase 6 of the Phase Plan asks
// for: a repository with genuine, non-trivial code for SonarQube to
// analyze.
async function main(): Promise<void> {
  console.log("isEven(4):", isEven(4));
  console.log("classifyScore(85):", classifyScore(85));
  console.log("add(2, 3):", add(2, 3));
  console.log("headers:", buildJsonHeaders());
  console.log("isJsonResponse:", isJsonResponse("application/json"));
  console.log("describeContentType:", describeContentType("text/html"));

  const lines: string[] = [];
  await writeReportLine(lines, "first line");
  console.log(summarize(lines));
}

void main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
