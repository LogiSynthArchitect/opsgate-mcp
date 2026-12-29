import React from "react";
import { motion, useReducedMotion } from "motion/react";
import { ShieldCheck } from "lucide-react";
import "./PageFooterSection.css";

export interface FooterLinkItem {
  label: string;
  href: string;
  external?: boolean;
}

export interface PageFooterSectionProps {
  /** Product or workspace name displayed in the copyright line. */
  productName: string;
  /** Concise operational posture or disclaimer text. */
  postureNote: string;
  /** Optional single compact row of footer links. */
  links?: FooterLinkItem[];
  /** Optional year override for the copyright line. */
  year?: number;
  /** Optional calm pulsing system status label (e.g., All checks passing). */
  statusLabel?: string;
  /** Optional custom CTA link slot. */
  cta?: React.ReactNode;
  /** Optional trailing metadata slot. */
  meta?: React.ReactNode;
}

const EASE = [0.22, 1, 0.36, 1] as const;

export function PageFooterSection({
  productName,
  postureNote,
  links = [],
  year = 2026,
  statusLabel,
  cta,
  meta,
}: PageFooterSectionProps) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.footer
      className="hc-pfs"
      aria-label={`${productName} footer`}
      initial={prefersReduced ? false : { opacity: 0 }}
      whileInView={{ opacity: 1 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: prefersReduced ? 0.06 : 0.32, ease: EASE }}
    >
      <motion.span
        className="hc-pfs-rule"
        aria-hidden="true"
        initial={prefersReduced ? false : { scaleX: 0 }}
        whileInView={{ scaleX: 1 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: prefersReduced ? 0.06 : 0.55, ease: EASE }}
      />

      <div className="hc-pfs-inner">
        <div className="hc-pfs-top">
          <motion.div
            className="hc-pfs-brand-group"
            initial={prefersReduced ? false : { opacity: 0, y: 8 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: prefersReduced ? 0.06 : 0.32, delay: 0.08, ease: EASE }}
          >
            <motion.div
              className="hc-pfs-brand"
              whileHover={prefersReduced ? undefined : { y: -1 }}
            >
              <motion.span
                className="hc-pfs-brand-icon-wrap"
                whileHover={prefersReduced ? undefined : { scale: 1.15, rotate: -6 }}
                transition={{ type: "spring", stiffness: 480, damping: 22 }}
              >
                <ShieldCheck
                  size={15}
                  strokeWidth={2}
                  className="hc-pfs-brand-icon"
                  aria-hidden="true"
                />
              </motion.span>
              <span>
                {productName} &copy; {year}
              </span>
            </motion.div>

            {statusLabel ? (
              <span className="hc-pfs-status">
                <span className="hc-pfs-status-dot" aria-hidden="true" />
                <span>{statusLabel}</span>
              </span>
            ) : null}
          </motion.div>

          <motion.nav
            className="hc-pfs-links"
            aria-label="Footer links"
            initial={prefersReduced ? false : { opacity: 0, y: 8 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: prefersReduced ? 0.06 : 0.32, delay: 0.14, ease: EASE }}
          >
            {links.map((link) => (
              <motion.a
                key={link.href}
                href={link.href}
                className="hc-pfs-link"
                target={link.external ? "_blank" : undefined}
                rel={link.external ? "noopener noreferrer" : undefined}
                whileTap={prefersReduced ? undefined : { scale: 0.96 }}
              >
                <span>{link.label}</span>
              </motion.a>
            ))}
            {cta}
          </motion.nav>
        </div>

        <motion.div
          className="hc-pfs-bottom"
          initial={prefersReduced ? false : { opacity: 0, y: 6 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: prefersReduced ? 0.06 : 0.32, delay: 0.2, ease: EASE }}
        >
          <p className="hc-pfs-note">{postureNote}</p>
          {meta}
        </motion.div>
      </div>
    </motion.footer>
  );
}
