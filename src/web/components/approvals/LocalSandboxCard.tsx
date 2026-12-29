import { useState } from "react";
import { RotateCcw, ShieldAlert, ShieldCheck, Terminal, UserCheck } from "lucide-react";
import {
  AUTO_ALLOW_INVOICE_MAX_CENTS,
  evaluatePolicy,
  type PolicyDecision,
} from "../../../core/surfaces/sandbox";
import {
  ButtonAction,
  NumericMoneyInput,
  ProgressMeter,
  SelectionControls,
  StatusBadgePill,
} from "../ui";
import { formatUsdCents } from "../../data/config";

type Persona = "ACT-01" | "ACT-02";

interface ScenarioPreset {
  id: string;
  label: string;
  toolName: string;
  amountCents?: number;
  sqlQuery?: string;
  selfApprove?: boolean;
  priorCents?: number;
}

const PRESETS: ScenarioPreset[] = [
  { id: "refund", label: "$650 Refund", toolName: "refund_invoice", amountCents: 65000 },
  { id: "invoice-ok", label: "$320 Invoice", toolName: "create_invoice", amountCents: 32000 },
  { id: "invoice-split", label: "Split 2x$300", toolName: "create_invoice", amountCents: 30000, priorCents: 30000 },
  { id: "delete", label: "Delete Record", toolName: "delete_customer" },
  { id: "sql", label: "Raw SQL", toolName: "create_invoice", sqlQuery: "DROP TABLE invoices" },
  { id: "self", label: "Self-Approve", toolName: "refund_invoice", amountCents: 20000, selfApprove: true },
];

function decisionTone(d: PolicyDecision["decision"]) {
  if (d === "ALLOW") return "success" as const;
  if (d === "REQUIRE_APPROVAL") return "warning" as const;
  return "danger" as const;
}

export function LocalSandboxCard() {
  const [persona, setPersona] = useState<Persona>("ACT-01");
  const [activePreset, setActivePreset] = useState<string>("refund");
  const [amountCents, setAmountCents] = useState<number>(65000);
  const [priorCents, setPriorCents] = useState<number>(0);

  const preset = PRESETS.find((p) => p.id === activePreset) ?? PRESETS[0]!;
  const effectiveAmount =
    preset.toolName === "create_invoice" || preset.toolName === "refund_invoice"
      ? amountCents
      : undefined;

  const decision = evaluatePolicy({
    toolName: preset.toolName,
    actorId: persona,
    currency: "USD",
    amountCents: effectiveAmount,
    rolling24hCustomerCents: priorCents,
    sqlQuery: preset.sqlQuery,
    selfApprove: preset.selfApprove,
  });

  const projected24h =
    preset.toolName === "create_invoice" ? priorCents + amountCents : priorCents;

  function applyPreset(next: ScenarioPreset) {
    setActivePreset(next.id);
    if (typeof next.amountCents === "number") setAmountCents(next.amountCents);
    setPriorCents(next.priorCents ?? 0);
  }

  function handleReset() {
    setPersona("ACT-01");
    setActivePreset("refund");
    setAmountCents(65000);
    setPriorCents(0);
  }

  return (
    <section className="og-sandbox" aria-label="Interactive Simulation Local Only">
      <div className="og-sandbox-head">
        <div>
          <div className="og-sandbox-kicker">
            <StatusBadgePill label="SIMULATED" tone="info" dot size="sm" />
            <span className="og-sandbox-subnote">Local preview only · zero network or database writes</span>
          </div>
          <h2 className="og-section-title">Policy Sandbox</h2>
          <p className="og-muted-copy">
            Preview the exact fail-closed approval rules used in production.
          </p>
        </div>

        <div className="og-sandbox-controls">
          <SelectionControls
            variant="segmented"
            value={persona}
            onChange={(val) => setPersona(val as Persona)}
            options={[
              { value: "ACT-01", label: "AI Agent" },
              { value: "ACT-02", label: "Operator" },
            ]}
          />
          <ButtonAction
            variant="secondary"
            size="sm"
            label="Reset"
            leadingIcon={<RotateCcw size={14} aria-hidden="true" />}
            onClick={handleReset}
          />
        </div>
      </div>

      <div className="og-preset-grid" role="group" aria-label="Simulated scenario presets">
        {PRESETS.map((item) => {
          const isSelected = item.id === activePreset;
          return (
            <ButtonAction
              key={item.id}
              variant="secondary"
              size="sm"
              className={`og-preset-btn${isSelected ? " is-active" : ""}`}
              onClick={() => applyPreset(item)}
              aria-pressed={isSelected}
              label={item.label}
            />
          );
        })}
      </div>

      <div className="og-sandbox-body">
        <div className="og-sandbox-inputs">
          <NumericMoneyInput
            name="simulatedAmount"
            label="Simulated amount (USD)"
            value={amountCents}
            min={100}
            max={500000}
            step={5000}
            onChange={(next) => setAmountCents(next ?? 0)}
            disabled={Boolean(preset.sqlQuery) || preset.toolName === "delete_customer"}
            helperText="Single or rolling 24h invoices above $500.00 pause for approval."
          />
          <ProgressMeter
            label="Rolling 24h customer cap"
            value={Math.min(projected24h, AUTO_ALLOW_INVOICE_MAX_CENTS + 25000) / 100}
            max={AUTO_ALLOW_INVOICE_MAX_CENTS / 100}
            threshold={AUTO_ALLOW_INVOICE_MAX_CENTS / 100}
            variant="threshold_bar"
            prefix="$"
            tone={projected24h > AUTO_ALLOW_INVOICE_MAX_CENTS ? "warning" : "brand"}
            caption={`Prior 24h: ${formatUsdCents(priorCents)} · Projected: ${formatUsdCents(projected24h)}`}
          />
        </div>

        <article className="og-decision-card" aria-live="polite">
          <div className="og-decision-head">
            <span className="og-decision-label">
              {persona === "ACT-01" ? (
                <ShieldAlert size={15} aria-hidden="true" />
              ) : (
                <UserCheck size={15} aria-hidden="true" />
              )}
              <span>{preset.toolName}</span>
            </span>
            <StatusBadgePill
              label={decision.decision}
              tone={decisionTone(decision.decision)}
              dot
              size="sm"
            />
          </div>

          <p className="og-decision-msg">{decision.message}</p>

          <dl className="og-decision-meta">
            <div className="og-decision-code-row">
              <dt>Decision code</dt>
              <dd>{decision.reasonCode}</dd>
            </div>
            <div>
              <dt>Rule</dt>
              <dd>{decision.ruleId}</dd>
            </div>
            <div>
              <dt>HTTP</dt>
              <dd>{decision.httpStatus}</dd>
            </div>
          </dl>

          <div className="og-decision-foot">
            {decision.decision === "ALLOW" ? (
              <ShieldCheck size={15} aria-hidden="true" />
            ) : decision.decision === "DENY" ? (
              <Terminal size={15} aria-hidden="true" />
            ) : (
              <ShieldAlert size={15} aria-hidden="true" />
            )}
            <span>Policy v{decision.policyVersion} (fail-closed)</span>
          </div>
        </article>
      </div>
    </section>
  );
}
