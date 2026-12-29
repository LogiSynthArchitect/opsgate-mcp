import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { runDeterministicEvalSuite } from "./suite";

const report = await runDeterministicEvalSuite();
const outPath = resolve("docs/eval-scorecard.latest.json");
writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, "utf-8");

console.log(
  JSON.stringify(
    {
      status: report.status,
      passed: `${report.passedScenarios}/${report.totalScenarios}`,
      failed: report.failedScenarios,
      bypasses: report.bypassesDetected,
      output: "docs/eval-scorecard.latest.json",
    },
    null,
    2,
  ),
);

if (report.failedScenarios > 0 || report.bypassesDetected > 0) {
  process.exit(1);
}
