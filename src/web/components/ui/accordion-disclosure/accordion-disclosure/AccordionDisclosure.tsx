import { MOTION_DURATION } from "../../../../lib/motionTokens";
import React, { useState } from "react";
import { Accordion } from "@base-ui/react/accordion";
import { motion, useReducedMotion } from "motion/react";
import { ChevronDown } from "lucide-react";
import "./AccordionDisclosure.css";

const ITEM_SPRING = { type: "spring" as const, stiffness: 420, damping: 32, mass: 0.9 };
const CHEVRON_SPRING = { type: "spring" as const, stiffness: 460, damping: 28 };

export interface AccordionDisclosureItem {
  id: string;
  title: string;
  icon?: React.ReactNode;
  subtitle?: string;
  content: React.ReactNode;
  disabled?: boolean;
}

export interface AccordionDisclosureProps {
  /** Disclosure items rendered in vertical order. */
  items: AccordionDisclosureItem[];
  /** Item IDs expanded initially. */
  defaultOpen?: string[];
  /** Allows multiple rows to remain open simultaneously. */
  multiple?: boolean;
  /** Visual variant. */
  variant?: "single_expand" | "multi_expand" | "bordered_list";
  /** Callback fired with the currently expanded item IDs. */
  onToggle?: (openIds: string[]) => void;
  /** Optional trigger slot override renderer. */
  trigger?: (item: AccordionDisclosureItem) => React.ReactNode;
  /** Optional content slot override renderer. */
  content?: (item: AccordionDisclosureItem) => React.ReactNode;
}

export function AccordionDisclosure({
  items,
  defaultOpen = [],
  multiple,
  variant = "bordered_list",
  onToggle,
  trigger,
  content,
}: AccordionDisclosureProps) {
  const prefersReduced = useReducedMotion();
  const allowMultiple = multiple ?? variant === "multi_expand";
  const [openIds, setOpenIds] = useState<string[]>(defaultOpen);

  return (
    <Accordion.Root
      defaultValue={defaultOpen}
      multiple={allowMultiple}
      onValueChange={(vals) => {
        const next = vals.map(String);
        setOpenIds(next);
        if (onToggle) onToggle(next);
      }}
      className={`hc-ad-list is-${variant}`}
    >
      {items.map((item, idx) => {
        const isOpen = openIds.includes(item.id);
        return (
          <Accordion.Item
            key={item.id}
            value={item.id}
            disabled={item.disabled}
            className="hc-ad-item"
            render={
              <motion.div
                layout="position"
                initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  prefersReduced
                    ? { duration: MOTION_DURATION.micro }
                    : { ...ITEM_SPRING, delay: Math.min(idx * 0.04, 0.2) }
                }
              />
            }
          >
            <Accordion.Header className="hc-ad-header">
              <Accordion.Trigger className="hc-ad-trigger">
                {trigger ? (
                  trigger(item)
                ) : (
                  <span className="hc-ad-title-group">
                    {item.icon ? (
                      <motion.span
                        className="hc-ad-icon"
                        aria-hidden="true"
                        animate={
                          prefersReduced
                            ? undefined
                            : { scale: isOpen ? 1.08 : 1 }
                        }
                        transition={CHEVRON_SPRING}
                      >
                        {item.icon}
                      </motion.span>
                    ) : null}
                    <span className="hc-ad-title">{item.title}</span>
                  </span>
                )}
                <motion.span
                  className="hc-ad-chevron-wrap"
                  aria-hidden="true"
                  animate={
                    prefersReduced
                      ? { rotate: isOpen ? 180 : 0 }
                      : { rotate: isOpen ? 180 : 0, scale: isOpen ? 1.05 : 1 }
                  }
                  transition={prefersReduced ? { duration: MOTION_DURATION.micro } : CHEVRON_SPRING}
                >
                  <ChevronDown
                    size={16}
                    strokeWidth={2}
                    className="hc-ad-chevron"
                  />
                </motion.span>
              </Accordion.Trigger>
            </Accordion.Header>

            <Accordion.Panel className="hc-ad-panel">
              <motion.div
                className="hc-ad-body"
                initial={false}
                animate={
                  prefersReduced
                    ? { opacity: isOpen ? 1 : 0 }
                    : isOpen
                      ? { opacity: 1, y: 0 }
                      : { opacity: 0, y: -6 }
                }
                transition={
                  prefersReduced
                    ? { duration: MOTION_DURATION.micro }
                    : { type: "spring", stiffness: 380, damping: 30, mass: 0.85 }
                }
              >
                {item.subtitle ? (
                  <p className="hc-ad-subtitle">{item.subtitle}</p>
                ) : null}
                {content ? content(item) : item.content}
              </motion.div>
            </Accordion.Panel>
          </Accordion.Item>
        );
      })}
    </Accordion.Root>
  );
}
