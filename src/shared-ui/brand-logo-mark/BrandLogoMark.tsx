import "./BrandLogoMark.css";

export type BrandLogoMarkVariant = "badge" | "bare";
export type BrandLogoMarkSize = "sm" | "md" | "lg";

export interface BrandLogoMarkProps {
  /** Visual framing: "badge" places the white mark on a brand-colored tile; "bare" renders the standalone mark. */
  variant?: BrandLogoMarkVariant;
  /** Preset optical size matching sidebar, card, and hero slots. */
  size?: BrandLogoMarkSize;
  /** Accessible brand label when not purely decorative. */
  label?: string;
  /** Hide from assistive technology when paired directly beside visible brand text. */
  decorative?: boolean;
  /** Optional custom asset path for light / badge rendering. */
  lightSrc?: string;
  /** Optional custom asset path for dark-mode bare rendering. */
  darkSrc?: string;
  /** Optional custom asset path for white-on-brand badge rendering. */
  badgeSrc?: string;
  /** Optional extra class name. */
  className?: string;
}

export function BrandLogoMark({
  variant = "badge",
  size = "md",
  label = "OpsGate MCP logo",
  decorative = false,
  lightSrc = "/brand/opsgate-symbol-color.svg",
  darkSrc = "/brand/opsgate-symbol-dark.svg",
  badgeSrc = "/brand/opsgate-symbol-color-white.svg",
  className,
}: BrandLogoMarkProps) {
  const classes = ["hc-blm", `is-${variant}`, `is-${size}`, className]
    .filter(Boolean)
    .join(" ");

  if (variant === "badge") {
    return (
      <span
        className={classes}
        role={decorative ? undefined : "img"}
        aria-label={decorative ? undefined : label}
        aria-hidden={decorative ? "true" : undefined}
      >
        <img
          src={badgeSrc}
          alt={decorative ? "" : label}
          className="hc-blm-img"
          draggable={false}
        />
      </span>
    );
  }

  return (
    <span
      className={classes}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : label}
      aria-hidden={decorative ? "true" : undefined}
    >
      <img
        src={lightSrc}
        alt={decorative ? "" : label}
        className="hc-blm-img hc-blm-img-light"
        draggable={false}
      />
      <img
        src={darkSrc}
        alt=""
        aria-hidden="true"
        className="hc-blm-img hc-blm-img-dark"
        draggable={false}
      />
    </span>
  );
}
