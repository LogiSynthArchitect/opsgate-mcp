import { MOTION_DURATION } from "../../../../lib/motionTokens";
import React, { useId, useMemo, useState } from "react";
import { flexRender, type SortingState } from "@tanstack/react-table";
import {
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useLegacyTable,
  type LegacyColumnDef,
} from "@tanstack/react-table/legacy";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, ArrowUpDown, Search } from "lucide-react";
import "./DataTableList.css";

export type RowStatusTone = "brand" | "success" | "warning" | "danger" | "muted";

export interface TableColumn<T extends { id: string }> {
  key: keyof T & string;
  label: string;
  align?: "left" | "right";
  sortable?: boolean;
  tabular?: boolean;
  render?: (row: T) => React.ReactNode;
}

export interface TableTab {
  id: string;
  label: string;
  count?: number;
}

export interface DataTableListProps<T extends { id: string; status?: string; statusTone?: RowStatusTone }> {
  /** Heading displayed at the top of the table container. */
  title: string;
  /** Column definitions (supports alignment, sorting, tabular numbers, custom render). */
  columns: TableColumn<T>[];
  /** Record rows rendered on desktop as a table and on mobile as calm stacked cards. */
  rows: T[];
  /** Optional filter tabs above the table. */
  tabs?: TableTab[];
  /** Active filter tab id. */
  activeTab?: string;
  /** Controlled search query value. */
  searchValue?: string;
  /** Search change callback. */
  onSearchChange?: (value: string) => void;
  /** Callback fired when a user activates a row or its trailing arrow action. */
  onRowSelect?: (row: T) => void;
  /** Optional toolbar slot (e.g. primary Create button or secondary filter menu). */
  toolbar?: React.ReactNode;
  /** Optional custom empty state slot when no rows match. */
  emptyState?: React.ReactNode;
}

export function DataTableList<
  T extends { id: string; status?: string; statusTone?: RowStatusTone }
>({
  title,
  columns,
  rows,
  tabs = [],
  activeTab,
  searchValue = "",
  onSearchChange,
  onRowSelect,
  toolbar,
  emptyState,
}: DataTableListProps<T>) {
  const prefersReduced = useReducedMotion();
  const tabGroupId = useId();
  const [sorting, setSorting] = useState<SortingState>([]);
  const [localTab, setLocalTab] = useState(activeTab ?? tabs[0]?.id ?? "");

  const currentTab = activeTab ?? localTab;

  const columnDefs = useMemo<LegacyColumnDef<T>[]>(
    () =>
      columns.map((col) => ({
        id: col.key,
        accessorFn: (row: T) => row[col.key],
        header: col.label,
        enableSorting: Boolean(col.sortable),
        cell: (ctx) => {
          const row = ctx.row.original;
          const raw = ctx.getValue();
          if (col.render) return col.render(row);
          if (col.key === "status" && row.status) {
            return (
              <span className={`hc-dt-pill tone-${row.statusTone ?? "muted"}`}>
                {row.status}
              </span>
            );
          }
          return raw == null ? "-" : String(raw);
        },
        meta: {
          align: col.align,
          tabular: col.tabular,
          sortable: col.sortable,
          label: col.label,
        },
      })),
    [columns]
  );

  const table = useLegacyTable<T>({
    data: rows,
    columns: columnDefs,
    state: {
      sorting,
      globalFilter: searchValue,
    },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  const visibleRows = table.getRowModel().rows;

  return (
    <section className="hc-dt-shell" aria-label={title}>
      <header className="hc-dt-head">
        <div className="hc-dt-title-row">
          <div className="hc-dt-title-group">
            <h2 className="hc-dt-title">{title}</h2>
            <span className="hc-dt-count" aria-label={`${visibleRows.length} records`}>
              {visibleRows.length}
            </span>
          </div>
          {toolbar ? <div className="hc-dt-toolbar">{toolbar}</div> : null}
        </div>

        {(tabs.length > 0 || onSearchChange) && (
          <div className="hc-dt-controls">
            {tabs.length > 0 ? (
              <div className="hc-dt-tabs" role="tablist" aria-label={`${title} filters`}>
                {tabs.map((tab) => {
                  const selected = tab.id === currentTab;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      className={selected ? "hc-dt-tab is-active" : "hc-dt-tab"}
                      onClick={() => setLocalTab(tab.id)}
                      style={{ position: "relative" }}
                    >
                      {selected ? (
                        <motion.span
                          layoutId={`hc-dt-tab-pill-${tabGroupId}`}
                          aria-hidden="true"
                          style={{
                            position: "absolute",
                            inset: 0,
                            borderRadius: "inherit",
                            background: "var(--color-surface-elevated)",
                            zIndex: 0,
                          }}
                          transition={
                            prefersReduced
                              ? { duration: MOTION_DURATION.micro }
                              : { type: "spring", stiffness: 380, damping: 32 }
                          }
                        />
                      ) : null}
                      <span style={{ position: "relative", zIndex: 1 }}>{tab.label}</span>
                      {typeof tab.count === "number" ? (
                        <span className="hc-dt-tab-count" style={{ position: "relative", zIndex: 1 }}>
                          {tab.count}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ) : null}

            {onSearchChange ? (
              <label className="hc-dt-search">
                <Search size={15} strokeWidth={2.1} aria-hidden="true" />
                <input
                  type="search"
                  value={searchValue}
                  placeholder="Search records..."
                  onChange={(event) => onSearchChange(event.target.value)}
                />
              </label>
            ) : null}
          </div>
        )}
      </header>

      {visibleRows.length === 0 ? (
        <div className="hc-dt-empty">
          {emptyState ?? (
            <p className="hc-dt-empty-copy">No records match the current filter.</p>
          )}
        </div>
      ) : (
        <div className="hc-dt-table-wrap">
          <table className="hc-dt-table">
            <thead>
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map((header) => {
                    const colDef = header.column.columnDef;
                    const meta = (colDef.meta ?? {}) as {
                      align?: "left" | "right";
                      sortable?: boolean;
                    };
                    const sortState = header.column.getIsSorted();
                    const alignClass = meta.align === "right" ? " is-right" : "";
                    return (
                      <th
                        key={header.id}
                        scope="col"
                        className={`hc-dt-th${alignClass}`}
                        aria-sort={
                          sortState === "asc"
                            ? "ascending"
                            : sortState === "desc"
                              ? "descending"
                              : "none"
                        }
                      >
                        {meta.sortable ? (
                          <button
                            type="button"
                            className={`hc-dt-sort-btn${sortState ? " is-sorted" : ""}`}
                            onClick={header.column.getToggleSortingHandler()}
                          >
                            <span>{flexRender(colDef.header, header.getContext())}</span>
                            <ArrowUpDown size={13} strokeWidth={2.1} aria-hidden="true" />
                          </button>
                        ) : (
                          flexRender(colDef.header, header.getContext())
                        )}
                      </th>
                    );
                  })}
                  {onRowSelect ? <th scope="col" className="hc-dt-th is-action" aria-label="Open" /> : null}
                </tr>
              ))}
            </thead>
            <tbody className="hc-dt-tbody">
              {visibleRows.map((row) => (
                <tr
                  key={row.id}
                  className={onRowSelect ? "hc-dt-row is-clickable" : "hc-dt-row"}
                  onClick={onRowSelect ? () => onRowSelect(row.original) : undefined}
                >
                  {row.getVisibleCells().map((cell) => {
                    const meta = (cell.column.columnDef.meta ?? {}) as {
                      align?: "left" | "right";
                      tabular?: boolean;
                      label?: string;
                    };
                    const classes = [
                      "hc-dt-td",
                      meta.align === "right" ? "is-right" : "",
                      meta.tabular ? "is-tabular" : "",
                    ]
                      .filter(Boolean)
                      .join(" ");
                    return (
                      <td key={cell.id} className={classes} data-label={meta.label}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    );
                  })}
                  {onRowSelect ? (
                    <td className="hc-dt-td is-action">
                      <button
                        type="button"
                        className="hc-dt-arrow-btn"
                        aria-label="Open record"
                        onClick={(event) => {
                          event.stopPropagation();
                          onRowSelect(row.original);
                        }}
                      >
                        <ArrowRight size={14} strokeWidth={2.3} aria-hidden="true" />
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
