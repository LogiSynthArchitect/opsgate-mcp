import {
  makeErrorState,
  sortNewestFirst,
  type EvalRunRecord,
  type EvalRunStatus,
  type OpsGateClientPort,
  type SurfaceViewState,
} from "./client-port";

export type { EvalRunStatus } from "./client-port";
export type EvalScorecardSummary = EvalRunRecord;

export interface EvalScorecardView {
  latest: EvalScorecardSummary | null;
  history: EvalScorecardSummary[];
  zeroBypassGuarantee: boolean;
}

export class EvalScorecardUnavailableError extends Error {
  readonly httpStatus = 503;

  constructor(message = "Evaluation scorecard is temporarily unavailable.") {
    super(message);
    this.name = "EvalScorecardUnavailableError";
  }
}

/** @query */
export async function getEvalScorecard(
  port: OpsGateClientPort,
): Promise<SurfaceViewState<EvalScorecardView>> {
  try {
    const runs = await port.fetchEvalScorecard();
    const history = sortNewestFirst(runs);
    const latest = history[0] ?? null;
    if (!latest) {
      return {
        state: "empty",
        data: { latest: null, history: [], zeroBypassGuarantee: false },
        errorCode: null,
        errorMessage: null,
      };
    }
    const zeroBypassGuarantee =
      latest.bypassesDetected === 0 &&
      latest.failedScenarios === 0 &&
      latest.totalScenarios > 0;
    return {
      state: "idle",
      data: { latest, history, zeroBypassGuarantee },
      errorCode: null,
      errorMessage: null,
    };
  } catch (err) {
    return makeErrorState<EvalScorecardView>(err, "EVAL_UNAVAILABLE");
  }
}
