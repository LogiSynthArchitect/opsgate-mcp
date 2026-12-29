import { MOTION_DURATION } from "../../../../lib/motionTokens";
import React from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Filter, Loader2, Search, SlidersHorizontal, X } from "lucide-react";
import "./FilterSearchBar.css";

export type FilterSearchVariant = "tabs" | "pill_search" | "faceted";

export interface FacetChip {
  id: string;
  field: string;
  operator?: string;
  value: string;
}

export interface FilterOption {
  value: string;
  label: string;
  count?: number;
}

export interface FilterSearchBarProps {
  /** Search text query. */
  query: string;
  /** Currently active tab or status filter value. */
  activeFilter: string;
  /** Segmented filter options displayed as pills/tabs. */
  filterOptions: FilterOption[];
  /** Optional removable compound filter chips (field | is | value). */
  activeChips?: FacetChip[];
  /** Layout variant. */
  variant?: FilterSearchVariant;
  /** Optional search placeholder. */
  placeholder?: string;
  /** Shows subtle busy spinner on refresh without wiping typed text. */
  loading?: boolean;
  /** Optional validation hint for unsupported filter input. */
  error?: string;
  /** Called whenever the search query or active filter changes. */
  onChange: (next: { query: string; activeFilter: string }) => void;
  /** Called when removing a single compound filter chip. */
  onRemoveChip?: (chipId: string) => void;
  /** Called when clearing all filters and search text. */
  onClear: () => void;
  /** Optional leading controls slot (e.g., time-window dropdown). */
  leadingControls?: React.ReactNode;
  /** Optional trailing actions slot (e.g., view switcher or menu). */
  trailingActions?: React.ReactNode;
}

const SPRING_SNAPPY = {
  type: "spring" as const,
  stiffness: 480,
  damping: 32,
  mass: 0.72,
};

export function FilterSearchBar({
  query,
  activeFilter,
  filterOptions,
  activeChips = [],
  variant = "faceted",
  placeholder = "Search tools, approvals, or IDs...",
  loading = false,
  error,
  onChange,
  onRemoveChip,
  onClear,
  leadingControls,
  trailingActions,
}: FilterSearchBarProps) {
  const prefersReduced = useReducedMotion();
  const activeCount =
    activeChips.length +
    (activeFilter && activeFilter !== "all" ? 1 : 0) +
    (query.trim() ? 1 : 0);

  return (
    <motion.div
      layout={!prefersReduced}
      className={`hc-fsb hc-fsb--${variant}`}
      role="search"
      aria-label="Filter and search records"
      aria-busy={loading}
      initial={prefersReduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={prefersReduced ? { duration: MOTION_DURATION.instant } : { duration: MOTION_DURATION.slow, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="hc-fsb-row">
        <div className="hc-fsb-left">
          <motion.div
            className="hc-fsb-filter-pill"
            aria-live="polite"
            whileHover={prefersReduced ? undefined : { y: -1 }}
            transition={{ duration: MOTION_DURATION.fast }}
          >
            {loading ? (
              <Loader2 size={14} className="hc-fsb-spin" aria-hidden="true" />
            ) : (
              <Filter size={14} strokeWidth={2} aria-hidden="true" />
            )}
            <span>Filter</span>
            <AnimatePresence mode="popLayout" initial={false}>
              {activeCount > 0 ? (
                <motion.span
                  key={activeCount}
                  className="hc-fsb-count"
                  initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.5, y: -4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.5, y: 4 }}
                  transition={prefersReduced ? { duration: MOTION_DURATION.instant } : SPRING_SNAPPY}
                >
                  {activeCount}
                </motion.span>
              ) : null}
            </AnimatePresence>
          </motion.div>

          <div className="hc-fsb-search-wrap">
            <Search
              size={15}
              strokeWidth={1.9}
              className="hc-fsb-search-icon"
              aria-hidden="true"
            />
            <input
              type="search"
              className="hc-fsb-search"
              value={query}
              placeholder={placeholder}
              onChange={(e) =>
                onChange({ query: e.target.value, activeFilter })
              }
              onKeyDown={(e) => {
                if (e.key === "Escape" && activeCount > 0) onClear();
              }}
            />
            <span className="hc-fsb-search-ring" aria-hidden="true" />
            <AnimatePresence>
              {query ? (
                <motion.button
                  key="hc-fsb-clear-q"
                  type="button"
                  className="hc-fsb-search-clear"
                  aria-label="Clear search query"
                  onClick={() => onChange({ query: "", activeFilter })}
                  initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.7 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.7 }}
                  whileTap={prefersReduced ? undefined : { scale: 0.86 }}
                  transition={{ duration: MOTION_DURATION.fast }}
                >
                  <X size={13} strokeWidth={2.2} aria-hidden="true" />
                </motion.button>
              ) : null}
            </AnimatePresence>
          </div>

          {leadingControls}
        </div>

        {trailingActions ? (
          <div className="hc-fsb-right">{trailingActions}</div>
        ) : null}
      </div>

      {variant === "tabs" || filterOptions.length > 0 ? (
        <div className="hc-fsb-tabs" role="tablist" aria-label="Status filters">
          {filterOptions.map((opt) => {
            const isActive = opt.value === activeFilter;
            return (
              <motion.button
                key={opt.value}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`hc-fsb-tab${isActive ? " is-active" : ""}`}
                onClick={() => onChange({ query, activeFilter: opt.value })}
                whileTap={prefersReduced ? undefined : { scale: 0.95 }}
                transition={{ duration: MOTION_DURATION.snappy }}
              >
                {isActive ? (
                  <motion.span
                    layoutId="hc-fsb-active-tab"
                    className="hc-fsb-tab-bg"
                    transition={
                      prefersReduced
                        ? { duration: MOTION_DURATION.instant }
                        : SPRING_SNAPPY
                    }
                  />
                ) : null}
                <span className="hc-fsb-tab-label">{opt.label}</span>
                {typeof opt.count === "number" ? (
                  <span className="hc-fsb-tab-count">{opt.count}</span>
                ) : null}
              </motion.button>
            );
          })}
        </div>
      ) : null}

      <AnimatePresence initial={false}>
        {activeChips.length > 0 || activeCount > 0 ? (
          <motion.div
            key="hc-fsb-chips-bar"
            layout={!prefersReduced}
            className="hc-fsb-chips-row"
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: prefersReduced ? 0.06 : 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="hc-fsb-chips">
              <AnimatePresence mode="popLayout" initial={false}>
                {activeChips.map((chip) => (
                  <motion.span
                    key={chip.id}
                    layout={!prefersReduced}
                    className="hc-fsb-chip"
                    initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.88, y: 4 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.84, y: -4 }}
                    transition={prefersReduced ? { duration: MOTION_DURATION.instant } : SPRING_SNAPPY}
                  >
                    <span className="hc-fsb-chip-seg is-field">
                      <SlidersHorizontal size={12} strokeWidth={1.9} aria-hidden="true" />
                      <span>{chip.field}</span>
                    </span>
                    <span className="hc-fsb-chip-seg is-op">
                      {chip.operator ?? "is"}
                    </span>
                    <span className="hc-fsb-chip-seg is-val">{chip.value}</span>
                    <motion.button
                      type="button"
                      className="hc-fsb-chip-x"
                      aria-label={`Remove ${chip.field} filter`}
                      onClick={() => onRemoveChip?.(chip.id)}
                      whileTap={prefersReduced ? undefined : { scale: 0.82 }}
                    >
                      <X size={13} strokeWidth={2} aria-hidden="true" />
                    </motion.button>
                  </motion.span>
                ))}
              </AnimatePresence>
            </div>

            <motion.button
              type="button"
              className="hc-fsb-clear-all"
              onClick={onClear}
              whileHover={prefersReduced ? undefined : { scale: 1.03 }}
              whileTap={prefersReduced ? undefined : { scale: 0.95 }}
            >
              <span>Clear Filters</span>
              <kbd className="hc-fsb-kbd">ESC</kbd>
            </motion.button>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {error ? (
          <motion.p
            key="hc-fsb-err"
            className="hc-fsb-error"
            role="alert"
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: MOTION_DURATION.quick }}
          >
            {error}
          </motion.p>
        ) : null}
      </AnimatePresence>
    </motion.div>
  );
}
