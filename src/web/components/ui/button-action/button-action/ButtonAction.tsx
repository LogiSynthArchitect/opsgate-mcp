import { MOTION_DURATION } from "../../../../lib/motionTokens";
import React from "react";
import { Button } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, Loader2 } from "lucide-react";
import "./ButtonAction.css";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "destructive"
  | "icon_only"
  | "link";

export type ButtonSize = "sm" | "md" | "lg";

const buttonVariants = cva("hc-btn", {
  variants: {
    variant: {
      primary: "hc-btn-primary",
      secondary: "hc-btn-secondary",
      ghost: "hc-btn-ghost",
      destructive: "hc-btn-destructive",
      icon_only: "hc-btn-icon_only",
      link: "hc-btn-link",
    },
    size: {
      sm: "hc-btn-sm",
      md: "hc-btn-md",
      lg: "hc-btn-lg",
    },
  },
  defaultVariants: {
    variant: "primary",
    size: "md",
  },
});

export interface ButtonActionProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children">,
    VariantProps<typeof buttonVariants> {
  /** Visual role of the action button. */
  variant?: ButtonVariant;
  /** Size step (md and lg meet >= 44px touch target). */
  size?: ButtonSize;
  /** Shows an inline motion/react spinner without shifting button width. */
  loading?: boolean;
  /** Shows a settled checkmark morph matching CRED's load-to-tick feedback. */
  success?: boolean;
  /** Optional leading icon slot. */
  leadingIcon?: React.ReactNode;
  /** Optional primary label slot. */
  label?: React.ReactNode;
  /** Optional trailing icon slot. */
  trailingIcon?: React.ReactNode;
}

const SPRING_PRESS = {
  type: "spring" as const,
  stiffness: 420,
  damping: 30,
  mass: 0.85,
};

export function ButtonAction({
  variant = "primary",
  size = "md",
  disabled = false,
  loading = false,
  success = false,
  type = "button",
  onClick,
  leadingIcon,
  label,
  trailingIcon,
  className = "",
  ...rest
}: ButtonActionProps) {
  const prefersReduced = useReducedMotion();
  const isDisabled = disabled || loading;
  const overlayState = loading ? "loading" : success ? "success" : "idle";

  return (
    <motion.span
      className="hc-btn-shell"
      whileTap={isDisabled || prefersReduced ? undefined : { scale: 0.97 }}
      transition={prefersReduced ? { duration: MOTION_DURATION.micro } : SPRING_PRESS}
    >
      <Button
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        onClick={onClick}
        className={[
          buttonVariants({ variant, size }),
          overlayState !== "idle" ? "is-busy" : "",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
        {...rest}
      >
        <span
          className="hc-btn-content"
          aria-hidden={overlayState !== "idle" ? "true" : undefined}
        >
          {leadingIcon ? <span className="hc-btn-icon">{leadingIcon}</span> : null}
          {label !== undefined ? <span className="hc-btn-label">{label}</span> : null}
          {trailingIcon ? <span className="hc-btn-icon">{trailingIcon}</span> : null}
        </span>

        <AnimatePresence mode="wait" initial={false}>
          {overlayState === "loading" ? (
            <motion.span
              key="loading"
              className="hc-btn-overlay"
              aria-hidden="true"
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.72 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.72 }}
              transition={prefersReduced ? { duration: MOTION_DURATION.micro } : SPRING_PRESS}
            >
              <motion.span
                className="hc-btn-spin-wrap"
                animate={prefersReduced ? undefined : { rotate: 360 }}
                transition={prefersReduced ? undefined : { duration: MOTION_DURATION.pulse, ease: "linear", repeat: Infinity }}
              >
                <Loader2 size={16} strokeWidth={2.1} />
              </motion.span>
            </motion.span>
          ) : overlayState === "success" ? (
            <motion.span
              key="success"
              className="hc-btn-overlay"
              aria-hidden="true"
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.65 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.72 }}
              transition={prefersReduced ? { duration: MOTION_DURATION.micro } : SPRING_PRESS}
            >
              <Check size={16} strokeWidth={2.4} />
            </motion.span>
          ) : null}
        </AnimatePresence>
      </Button>
    </motion.span>
  );
}

export default ButtonAction;
