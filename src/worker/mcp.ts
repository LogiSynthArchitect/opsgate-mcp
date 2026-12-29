import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import {
  CancelBookingInputSchema,
  CreateInvoiceInputSchema,
  DeleteCustomerInputSchema,
  GetSkillInputSchema,
  ListRecordsInputSchema,
  RefundInvoiceInputSchema,
} from "../core/schemas";
import type { WorkerEnv } from "./env";
import { runCreateInvoiceTool, runApprovalRequiredTool } from "./mutation-handlers";
import { runReadTool, runSkillTool, type ToolResult } from "./read-handlers";
import type { OpsGateStore } from "./supabase";

function toMcpResponse(result: ToolResult, requestId: string) {
  return {
    isError: result.httpStatus >= 400,
    content: [
      {
        type: "text" as const,
        text: JSON.stringify({
          request_id: requestId,
          http_status: result.httpStatus,
          ...result.body,
        }),
      },
    ],
  };
}

export function createOpsGateMcpHandler(
  env: WorkerEnv,
  store: OpsGateStore,
  requestId: string,
) {
  return createMcpHandler(() => {
    const server = new McpServer({
      name: "opsgate-mcp",
      version: "0.1.0",
    });

    server.registerTool(
      "list_customers",
      {
        description: "List redacted synthetic DemoTenant customer records.",
        inputSchema: ListRecordsInputSchema,
      },
      async (args) => toMcpResponse(await runReadTool("list_customers", args, env, store, requestId), requestId),
    );

    server.registerTool(
      "list_bookings",
      {
        description: "List synthetic DemoTenant bookings.",
        inputSchema: ListRecordsInputSchema,
      },
      async (args) => toMcpResponse(await runReadTool("list_bookings", args, env, store, requestId), requestId),
    );

    server.registerTool(
      "list_invoices",
      {
        description: "List synthetic DemoTenant invoices.",
        inputSchema: ListRecordsInputSchema,
      },
      async (args) => toMcpResponse(await runReadTool("list_invoices", args, env, store, requestId), requestId),
    );

    server.registerTool(
      "get_skill",
      {
        description: "Fetch a bundled opsgate-skills markdown playbook by enum slug.",
        inputSchema: GetSkillInputSchema,
      },
      async (args) => toMcpResponse(await runSkillTool(args, env, store, requestId), requestId),
    );

    server.registerTool(
      "create_invoice",
      {
        description: "Create a USD invoice (integer amount_cents). Auto-allows <= $500 single and rolling 24h per customer; otherwise queues for human approval.",
        inputSchema: CreateInvoiceInputSchema,
      },
      async (args) => toMcpResponse(await runCreateInvoiceTool(args, env, store, requestId), requestId),
    );

    server.registerTool(
      "refund_invoice",
      {
        description: "Queue an invoice refund for human operator approval (never executes directly).",
        inputSchema: RefundInvoiceInputSchema,
      },
      async (args) =>
        toMcpResponse(await runApprovalRequiredTool("refund_invoice", args, env, store, requestId), requestId),
    );

    server.registerTool(
      "cancel_booking",
      {
        description: "Queue a booking cancellation for human operator approval (never executes directly).",
        inputSchema: CancelBookingInputSchema,
      },
      async (args) =>
        toMcpResponse(await runApprovalRequiredTool("cancel_booking", args, env, store, requestId), requestId),
    );

    server.registerTool(
      "delete_customer",
      {
        description: "Queue a customer archival/delete for human operator approval (never executes directly).",
        inputSchema: DeleteCustomerInputSchema,
      },
      async (args) =>
        toMcpResponse(await runApprovalRequiredTool("delete_customer", args, env, store, requestId), requestId),
    );

    return server;
  });
}
