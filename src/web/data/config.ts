export type ScreenId =
  | "S-approvals"
  | "S-audit-timeline"
  | "S-eval-scorecard"
  | "S-operator-auth";

const UPWORK_BASE = "https://www.upwork.com/freelancers/~0175e3c2c2a67813db";

export const SCREEN_META: Record<
  ScreenId,
  { id: ScreenId; contentTag: string; label: string; title: string }
> = {
  "S-approvals": {
    id: "S-approvals",
    contentTag: "scr-01",
    label: "Approvals",
    title: "Approvals",
  },
  "S-audit-timeline": {
    id: "S-audit-timeline",
    contentTag: "scr-02",
    label: "Audit Timeline",
    title: "Audit Timeline",
  },
  "S-eval-scorecard": {
    id: "S-eval-scorecard",
    contentTag: "scr-03",
    label: "Eval Scorecard",
    title: "Eval Scorecard",
  },
  "S-operator-auth": {
    id: "S-operator-auth",
    contentTag: "scr-04",
    label: "Operator Sign In",
    title: "Access",
  },
};

export function getSetupUrl(screenId: ScreenId): string {
  const tag = SCREEN_META[screenId].contentTag;
  return `${UPWORK_BASE}?utm_source=opsgate_demo&utm_content=${tag}`;
}

export function formatUsdCents(cents: number | null): string {
  if (cents === null || !Number.isFinite(cents)) return "N/A";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
  }).format(cents / 100);
}

export function formatShortTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}
