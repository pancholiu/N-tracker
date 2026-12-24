import type { ReactNode } from "react";

/** "⋯" button that opens a small menu. Closes on choosing an item, Esc or leaving it. */
export function ActionMenu({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details
      className="menu"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") event.currentTarget.open = false;
      }}
    >
      <summary aria-label={label}>⋯</summary>
      {/* Focusable because Safari doesn't focus a clicked button: without it, the blur
          above would close the menu before the click lands. */}
      <div
        className="menu-items"
        tabIndex={-1}
        onClick={(event) => event.currentTarget.closest("details")?.removeAttribute("open")}
      >
        {children}
      </div>
    </details>
  );
}
