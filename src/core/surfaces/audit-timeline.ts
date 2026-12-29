import { AuditFilterSchema } from "../schemas";
import {
  makeErrorState,
  sortNewestFirst,
  ValidationError,
  type AuditDecisionState,
  type AuditEntryRecord,
  type OpsGateClientPort,
  type SurfaceViewState,
} from "./client-port";

export type { AuditDecisionState } from "./client-port";
export type AuditTimelineEntry = AuditEntryRecord;

export class AuditUnavailableError extends Error {
  readonly httpStatus = 503;

  constructor(message = "Audit timeline is temporarily unavailable.") {
    super(message);
    this.name = "AuditUnavailableError";
  }
}

/** @query */
export async function queryAuditTimeline(
  port: OpsGateClientPort,
  filters: {
    decision?: AuditDecisionState;
    toolName?: string;
    requestId?: string;
    limit?: number;
  } = {},
): Promise<SurfaceViewState<AuditTimelineEntry[]>> {
  const parsed = AuditFilterSchema.safeParse({
    decision: filters.decision,
    tool_name: filters.toolName,
    request_id: filters.requestId,
    limit: filters.limit ?? 25,
  });
  if (!parsed.success) {
    return makeErrorState<AuditTimelineEntry[]>(
      new ValidationError("Invalid audit timeline filter parameters."),
      "INVALID_FILTERS",
    );
  }
  try {
    const raw = await port.fetchAuditTimeline({
      decision: parsed.data.decision,
      toolName: parsed.data.tool_name,
      requestId: parsed.data.request_id,
      limit: Math.min(50, parsed.data.limit),
    });
    const sorted = sortNewestFirst(raw).slice(0, Math.min(50, parsed.data.limit));
    return {
      state: sorted.length === 0 ? "empty" : "idle",
      data: sorted,
      errorCode: null,
      errorMessage: null,
    };
  } catch (err) {
    return makeErrorState<AuditTimelineEntry[]>(err, "AUDIT_UNAVAILABLE");
  }
}
