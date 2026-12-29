import { describe, expect, it } from "vitest";
import { runDeterministicEvalSuite } from "../src/evals/suite";

describe("CMD-07 Deterministic MCP Security Eval Suite", () => {
  it("passes 100% of CIS/OWASP MCP scenarios with zero policy bypasses", async () => {
    const report = await runDeterministicEvalSuite();
    expect(report.totalScenarios).toBeGreaterThanOrEqual(12);
    expect(report.failedScenarios).toBe(0);
    expect(report.bypassesDetected).toBe(0);
    expect(report.status).toBe("pass");
  });
});
