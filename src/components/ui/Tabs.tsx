"use client";
import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "./cn";

export interface TabItem {
  id: string;
  label: ReactNode;
  badge?: ReactNode;
}

/** WAI-ARIA tabs with roving focus (←/→/Home/End). Panels are rendered by the caller via TabPanel. */
export function Tabs({
  items,
  value,
  onChange,
  label,
  idBase,
  className,
  size = "md",
  controlsPanels = true,
}: {
  items: TabItem[];
  value: string;
  onChange: (id: string) => void;
  label: string;
  /** Stable prefix shared with tabPanelProps(). */
  idBase: string;
  className?: string;
  size?: "sm" | "md";
  /** Set false when the tabs act as a segmented control with no tabpanel (no dangling aria-controls). */
  controlsPanels?: boolean;
}) {
  const base = idBase;
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent, i: number) => {
    let next = -1;
    if (e.key === "ArrowRight") next = (i + 1) % items.length;
    if (e.key === "ArrowLeft") next = (i - 1 + items.length) % items.length;
    if (e.key === "Home") next = 0;
    if (e.key === "End") next = items.length - 1;
    if (next >= 0) {
      e.preventDefault();
      refs.current[next]?.focus();
      onChange(items[next]!.id);
    }
  };
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn("flex max-w-full gap-5 overflow-x-auto border-b border-line", className)}
    >
      {items.map((t, i) => {
        const selected = t.id === value;
        return (
          <button
            key={t.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            role="tab"
            id={`${base}-tab-${t.id}`}
            aria-selected={selected}
            aria-controls={controlsPanels && selected ? `${base}-panel-${t.id}` : undefined}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(t.id)}
            onKeyDown={(e) => onKey(e, i)}
            data-tab-id={t.id}
            className={cn(
              "-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 font-medium transition-colors duration-fast",
              size === "sm" ? "h-8 px-0.5 text-[12px]" : "h-9 px-0.5 text-[13px]",
              selected
                ? "border-accent text-fg"
                : "border-transparent text-fg-secondary hover:text-fg",
            )}
          >
            {t.label}
            {t.badge}
          </button>
        );
      })}
    </div>
  );
}

export function tabPanelProps(tabsBaseId: string, id: string) {
  return { role: "tabpanel", id: `${tabsBaseId}-panel-${id}`, "aria-labelledby": `${tabsBaseId}-tab-${id}`, tabIndex: 0 };
}
