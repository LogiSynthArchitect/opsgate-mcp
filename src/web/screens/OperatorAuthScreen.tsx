import { useState } from "react";
import { AlertCircle, LogOut } from "lucide-react";
import {
  authenticateOperator,
  signOutOperator,
  type OperatorSessionState,
} from "../../core/surfaces/operator-auth";
import {
  ActionFormCard,
  BrandLogoMark,
  ButtonAction,
  HeroHeaderSection,
  InlineBannerNotice,
  StatusBadgePill,
  TextInputFamily,
  showToast,
} from "../components/ui";
import { IS_LIVE_BACKEND, opsGatePort } from "../data/demo-port";

export function OperatorAuthScreen({
  session,
  onSessionChange,
}: {
  session: OperatorSessionState;
  onSessionChange: (next: OperatorSessionState) => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("submitting");
    setErrorMsg(null);
    const res = await authenticateOperator(opsGatePort, email, password);
    if (res.state === "error" || res.state === "offline" || !res.data) {
      setStatus("error");
      setErrorMsg(res.errorMessage ?? "Sign-in rejected.");
      return;
    }
    onSessionChange(res.data);
    setPassword("");
    if (res.data.mode === "session_expired") {
      setStatus("error");
      setErrorMsg("This operator session is already expired. Sign in with fresh credentials.");
      return;
    }
    if (!res.data.canMutateApprovals) {
      setStatus("idle");
      showToast({
        tone: "warning",
        title: "Signed in as read-only viewer",
        description: "Only accounts with verified operator role can approve or reject actions.",
      });
      return;
    }
    setStatus("success");
    showToast({
      tone: "success",
      title: "Operator authenticated",
      description: "Approve and Reject actions are now unlocked.",
    });
  }

  async function handleSignOut() {
    const res = await signOutOperator(opsGatePort);
    if (res.data) {
      onSessionChange(res.data);
      setStatus("idle");
      setErrorMsg(null);
      showToast({ tone: "info", title: "Signed out", description: "Returned to read-only viewer mode." });
    }
  }

  return (
    <div className="og-page">
      <HeroHeaderSection
        title="Operator Sign In"
        subtitle="Authorized operators unlock real Approve and Reject actions."
      />

      <div className="og-auth-wrap">
        {session.mode === "session_expired" ? (
          <InlineBannerNotice
            tone="warning"
            title="Session expired"
            message="Your previous operator token expired. Sign in again to continue."
          />
        ) : null}

        {session.canMutateApprovals ? (
          <section className="og-sandbox" aria-label="Active operator session">
            <div className="og-decision-head">
              <div className="og-actions-row">
                <BrandLogoMark variant="badge" size="sm" decorative />
                <strong>Operator session active</strong>
              </div>
              <StatusBadgePill label="Authenticated" tone="success" dot size="sm" />
            </div>
            <dl className="og-kv">
              <dt>User ID</dt><dd>{session.userId ?? "verified"}</dd>
              <dt>Access</dt><dd>Approve &amp; Reject unlocked</dd>
            </dl>
            <div className="og-actions-row">
              <ButtonAction
                variant="secondary"
                size="md"
                label="Sign out"
                leadingIcon={<LogOut size={15} aria-hidden="true" />}
                onClick={() => void handleSignOut()}
              />
            </div>
          </section>
        ) : (
          <ActionFormCard
            title="Sign in as operator"
            subtitle={
              IS_LIVE_BACKEND
                ? "Invited operators only. No public sign-up."
                : "Local preview: live sign-in is offline. Invited operators only."
            }
            submitLabel={status === "submitting" ? "Verifying..." : "Sign in"}
            status={status === "submitting" ? "submitting" : status === "success" ? "success" : "idle"}
            onSubmit={handleSubmit}
            callout={
              errorMsg ? (
                <div role="alert" className="og-inline-alert">
                  <AlertCircle size={16} aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
              ) : null
            }
            fields={
              <div className="og-section-stack">
                <TextInputFamily
                  name="operatorEmail"
                  label="Operator email"
                  value={email}
                  onChange={setEmail}
                  placeholder="operator@company.com"
                  required
                />
                <TextInputFamily
                  name="operatorPassword"
                  label="Password"
                  variant="secret"
                  value={password}
                  onChange={setPassword}
                  placeholder="Enter operator password"
                  required
                  helperText="Minimum 8 characters. JWT is kept strictly in memory."
                />
              </div>
            }
          />
        )}
      </div>
    </div>
  );
}
