// Browser-safe pure policy facade for the SCR-01 Interactive Simulation (Local Only).
// Zero fetch, zero DOM globals, zero Node/DB/secret imports.

/** @internal */
export { evaluatePolicy } from "../policy";

/** @internal */
export {
  AUTO_ALLOW_INVOICE_MAX_CENTS,
  DEFAULT_POLICY_CONFIG,
  DEMO_TENANT_ID,
  POLICY_VERSION,
  SUPPORTED_CURRENCY,
  validatePolicyConfig,
  type PolicyConfig,
  type PolicyDecision,
  type PolicyDecisionType,
  type PolicyInput,
} from "../policy";
