import { MOTION_DURATION } from "../../../../lib/motionTokens";
import React, { useState } from "react";
import { DayPicker, type DateRange } from "react-day-picker";
import { Popover } from "@base-ui/react/popover";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Calendar, ChevronLeft, ChevronRight, Clock } from "lucide-react";
import "./DateTimePicker.css";

const POPOVER_SPRING = { type: "spring" as const, stiffness: 430, damping: 31, mass: 0.85 };
const TAP_SPRING = { type: "spring" as const, stiffness: 520, damping: 28 };

export interface DateTimePickerProps {
  /** Field name for semantic form binding. */
  name?: string;
  /** Controlled ISO-like date string (YYYY-MM-DDTHH:mm). */
  value?: string;
  /** Earliest selectable date (YYYY-MM-DD). */
  min?: string;
  /** Latest selectable date (YYYY-MM-DD). */
  max?: string;
  /** Whether a value is required before submitting. */
  required?: boolean;
  /** Display timezone label (e.g. UTC or Local). */
  timezone?: string;
  /** Validation error state flag. */
  error?: boolean;
  /** Callback invoked when the user confirms a date-time value. */
  onChange?: (next: string) => void;
  /** Optional helper copy below the trigger. */
  helperText?: React.ReactNode;
  /** Optional error recovery message when error is true. */
  errorText?: React.ReactNode;
}

function formatShort(date?: Date) {
  if (!date) return "-";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function toIsoDay(date?: Date) {
  if (!date) return "";
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}T09:00`;
}

export function DateTimePicker({
  name = "approvalWindow",
  value = "2027-01-08T09:00",
  min,
  max,
  required = false,
  timezone = "UTC",
  error = false,
  onChange,
  helperText,
  errorText,
}: DateTimePickerProps) {
  const prefersReduced = useReducedMotion();
  const [open, setOpen] = useState(true);
  const [tz, setTz] = useState<string>(timezone);
  const [range, setRange] = useState<DateRange | undefined>({
    from: new Date(2027, 0, 8),
    to: new Date(2027, 0, 12),
  });

  const minDate = min ? new Date(min) : undefined;
  const maxDate = max ? new Date(max) : undefined;
  const summaryLabel = range?.from
    ? `${formatShort(range.from)} – ${formatShort(range.to ?? range.from)}, 2027 · ${tz}`
    : `Select date range · ${tz}`;

  const handleSelect = (next?: DateRange) => {
    setRange(next);
    if (next?.from) {
      onChange?.(toIsoDay(next.from));
    }
  };

  return (
    <div className={["hc-dtp-wrap", error ? "has-error" : ""].filter(Boolean).join(" ")}>
      <input type="hidden" name={name} value={value} min={min} max={max} required={required} />

      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger className="hc-dtp-trigger" aria-label="Choose approval window">
          <Calendar size={16} strokeWidth={1.85} aria-hidden="true" />
          <span className="hc-dtp-trigger-text">{summaryLabel}</span>
          <Clock size={14} strokeWidth={1.85} aria-hidden="true" className="hc-dtp-trigger-clock" />
        </Popover.Trigger>

        <Popover.Portal>
          <Popover.Positioner sideOffset={8} align="start">
            <Popover.Popup className="hc-dtp">
              <motion.div
                className="hc-dtp-inner"
                initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={prefersReduced ? { duration: MOTION_DURATION.micro } : POPOVER_SPRING}
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={summaryLabel}
                    className="hc-dtp-summary"
                    initial={prefersReduced ? false : { opacity: 0, y: 3 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReduced ? undefined : { opacity: 0, y: -3 }}
                    transition={
                      prefersReduced
                        ? { duration: MOTION_DURATION.instant }
                        : { duration: MOTION_DURATION.fast, ease: [0.22, 1, 0.36, 1] }
                    }
                  >
                    {summaryLabel}
                  </motion.div>
                </AnimatePresence>

                <DayPicker
                  mode="range"
                  numberOfMonths={2}
                  defaultMonth={new Date(2027, 0, 1)}
                  selected={range}
                  onSelect={handleSelect}
                  disabled={[
                    new Date(2027, 0, 1),
                    ...(minDate ? [{ before: minDate }] : []),
                    ...(maxDate ? [{ after: maxDate }] : []),
                  ]}
                  className="hc-dtp-calendar"
                  components={{
                    Chevron: ({ orientation }) =>
                      orientation === "left" ? (
                        <ChevronLeft size={16} strokeWidth={1.9} aria-hidden="true" />
                      ) : (
                        <ChevronRight size={16} strokeWidth={1.9} aria-hidden="true" />
                      ),
                  }}
                />

                <div className="hc-dtp-legend">
                  <span className="hc-dtp-swatch" aria-hidden="true" />
                  <span>Unavailable</span>
                </div>

                <div className="hc-dtp-footer">
                  <motion.button
                    type="button"
                    className="hc-dtp-clear"
                    whileTap={prefersReduced ? undefined : { scale: 0.95 }}
                    transition={TAP_SPRING}
                    onClick={() => setRange(undefined)}
                  >
                    Clear dates
                  </motion.button>
                  <div className="hc-dtp-actions">
                    <motion.button
                      type="button"
                      className="hc-dtp-tz"
                      whileTap={prefersReduced ? undefined : { scale: 0.95 }}
                      transition={TAP_SPRING}
                      onClick={() => setTz((cur) => (cur === "UTC" ? "Local" : "UTC"))}
                    >
                      {tz}
                    </motion.button>
                    <motion.button
                      type="button"
                      className="hc-dtp-done"
                      whileTap={prefersReduced ? undefined : { scale: 0.95 }}
                      transition={TAP_SPRING}
                      onClick={() => {
                        if (range?.from) onChange?.(toIsoDay(range.from));
                        setOpen(false);
                      }}
                    >
                      Done
                    </motion.button>
                  </div>
                </div>
              </motion.div>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>

      {error && errorText ? (
        <p className="hc-dtp-error" role="alert">{errorText}</p>
      ) : helperText ? (
        <p className="hc-dtp-helper">{helperText}</p>
      ) : null}
    </div>
  );
}

export default DateTimePicker;
