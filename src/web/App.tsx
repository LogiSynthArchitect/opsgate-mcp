import { useEffect, useState } from "react";
import { MotionConfig } from "motion/react";
import { Activity, ClipboardCheck, FlaskConical, Moon, ShieldCheck, Sun } from "lucide-react";
import {
  getOperatorSessionState,
  type OperatorSessionState,
} from "../core/surfaces/operator-auth";
import {
  BrandLogoMark,
  ButtonAction,
  HeroHeaderSection,
  OpsGateToaster,
  OpsSidebarShell,
  PageFooterSection,
  StatusBadgePill,
} from "./components/ui";
import { LocalSandboxCard } from "./components/approvals/LocalSandboxCard";
import { getSetupUrl, SCREEN_META, type ScreenId } from "./data/config";
import { IS_LIVE_BACKEND, opsGatePort } from "./data/demo-port";
import { ApprovalsScreen } from "./screens/ApprovalsScreen";
import { AuditTimelineScreen } from "./screens/AuditTimelineScreen";
import { EvalScorecardScreen } from "./screens/EvalScorecardScreen";
import { OperatorAuthScreen } from "./screens/OperatorAuthScreen";
import "./App.css";
import "./components/ui/data-table-list/data-table-list/DataTableList.responsive.css";

const INITIAL_SESSION: OperatorSessionState = {
  mode: "viewer_readonly",
  userId: null,
  expiresAt: null,
  canMutateApprovals: false,
};

export function App() {
  const [screen, setScreen] = useState<ScreenId>("S-approvals");
  const [approvalsView, setApprovalsView] = useState<"queue" | "sandbox">("queue");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [session, setSession] = useState<OperatorSessionState>(INITIAL_SESSION);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    let active = true;
    void getOperatorSessionState(opsGatePort).then((res) => {
      if (active && res.data) setSession(res.data);
    });
    return () => {
      active = false;
    };
  }, []);

  const navItems = [
    {
      id: "S-approvals",
      label: "Approvals",
      icon: <ShieldCheck size={17} aria-hidden="true" />,
      badge: IS_LIVE_BACKEND ? "Live" : undefined,
    },
    {
      id: "S-policy-sandbox",
      label: "Policy Sandbox",
      icon: <FlaskConical size={17} aria-hidden="true" />,
      badge: "Try",
    },
    {
      id: "S-audit-timeline",
      label: "Audit Timeline",
      icon: <Activity size={17} aria-hidden="true" />,
    },
    {
      id: "S-eval-scorecard",
      label: "Eval Scorecard",
      icon: <ClipboardCheck size={17} aria-hidden="true" />,
      badge: "24/24",
    },
  ];

  function handleNavigate(nextId: string) {
    if (nextId === "S-policy-sandbox") {
      setScreen("S-approvals");
      setApprovalsView("sandbox");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (
      nextId === "S-approvals" ||
      nextId === "S-audit-timeline" ||
      nextId === "S-eval-scorecard" ||
      nextId === "S-operator-auth"
    ) {
      setScreen(nextId);
      if (nextId === "S-approvals") setApprovalsView("queue");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  const activeNavId =
    screen === "S-operator-auth"
      ? ""
      : screen === "S-approvals" && approvalsView === "sandbox"
        ? "S-policy-sandbox"
        : screen;

  const activePageTitle =
    screen === "S-approvals" && approvalsView === "sandbox"
      ? "Policy Sandbox"
      : SCREEN_META[screen].title;

  return (
    <MotionConfig reducedMotion="user">
      <OpsGateToaster />
      <OpsSidebarShell
        workspaceName="OpsGate MCP"
        workspaceLogo={<BrandLogoMark variant="badge" size="md" decorative />}
        workspaceBadge={IS_LIVE_BACKEND ? "Live" : "Sandbox"}
        items={navItems}
        activeId={activeNavId}
        pageTitle={activePageTitle}
        onNavigate={handleNavigate}
        utilityActions={
          <div className="og-actions-row">
            <StatusBadgePill
              label={session.canMutateApprovals ? "Operator" : "Viewer Read-Only"}
              tone={session.canMutateApprovals ? "success" : "neutral"}
              dot
              size="sm"
            />
            <ButtonAction
              variant="secondary"
              size="sm"
              className="og-theme-btn"
              onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
              aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
              leadingIcon={
                theme === "light" ? <Moon size={14} aria-hidden="true" /> : <Sun size={14} aria-hidden="true" />
              }
              label={theme === "light" ? "Dark" : "Light"}
            />
          </div>
        }
        sidebarFooter={
          <div className="og-section-stack">
            <span className="og-muted-copy" style={{ fontSize: "0.75rem", margin: 0 }}>
              {IS_LIVE_BACKEND ? "Live API connected" : "Local preview · zero DB writes"}
            </span>
            <span className="og-muted-copy" style={{ fontSize: "0.72rem", margin: 0, opacity: 0.8 }}>
              Fail-closed policy v1.0.0
            </span>
          </div>
        }
      >
        <div className={screen === "S-operator-auth" ? "og-shell-col is-auth" : "og-shell-col"}>
          <div className="og-shell-body">
            {screen === "S-approvals" && approvalsView === "sandbox" ? (
              <div className="og-page">
                <HeroHeaderSection
                  title="Policy Sandbox"
                  subtitle="Test the exact fail-closed policy rules locally with zero database or network writes."
                  primaryAction={
                    <a
                      href={getSetupUrl("S-approvals")}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="og-outline-link"
                    >
                      Request Custom Setup
                    </a>
                  }
                />
                <LocalSandboxCard />
              </div>
            ) : screen === "S-approvals" ? (
              <ApprovalsScreen
                session={session}
                onOpenAuth={() => handleNavigate("S-operator-auth")}
              />
            ) : screen === "S-audit-timeline" ? (
              <AuditTimelineScreen />
            ) : screen === "S-eval-scorecard" ? (
              <EvalScorecardScreen />
            ) : (
              <OperatorAuthScreen session={session} onSessionChange={setSession} />
            )}
          </div>

          <PageFooterSection
            productName="OpsGate MCP"
            postureNote="Fail-closed policy gate, append-only audit trail, and MIT open-source MCP server."
            statusLabel="24/24 evals passing (0 bypasses)"
            links={[
              {
                label: "Request Custom Setup",
                href: getSetupUrl(screen),
                external: true,
              },
            ]}
            meta={
              screen === "S-operator-auth" ? undefined : (
                <ButtonAction
                  variant="ghost"
                  size="sm"
                  className="og-footer-muted-btn"
                  onClick={() => handleNavigate("S-operator-auth")}
                  label="Operator Sign In"
                />
              )
            }
          />
        </div>
      </OpsSidebarShell>
    </MotionConfig>
  );
}
export default App;
