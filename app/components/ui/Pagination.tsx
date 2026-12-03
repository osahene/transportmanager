import { ChevronLeft, ChevronRight } from "lucide-react";

function pageWindow(current: number, total: number) {
  const pages: (number | "…")[] = [];
  const add = (p: number) => pages.push(p);
  if (total <= 7) {
    for (let i = 1; i <= total; i++) add(i);
    return pages;
  }
  add(1);
  if (current > 3) pages.push("…");
  for (let i = Math.max(2, current - 1); i <= Math.min(total - 1, current + 1); i++) add(i);
  if (current < total - 2) pages.push("…");
  add(total);
  return pages;
}

export default function Pagination({
  page,
  totalPages,
  totalItems,
  pageSize,
  onChange,
  noun = "results",
}: {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onChange: (page: number) => void;
  noun?: string;
}) {
  if (totalItems === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, totalItems);
  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-border px-4 py-3 sm:flex-row sm:px-5">
      <p className="text-sm text-muted">
        Showing <span className="tabular font-medium text-foreground">{from}–{to}</span> of{" "}
        <span className="tabular font-medium text-foreground">{totalItems}</span> {noun}
      </p>
      {totalPages > 1 && (
        <nav className="flex items-center gap-1" aria-label="Pagination">
          <button type="button" className="btn-icon" onClick={() => onChange(page - 1)} disabled={page <= 1} aria-label="Previous page">
            <ChevronLeft className="size-4" />
          </button>
          {pageWindow(page, totalPages).map((p, i) =>
            p === "…" ? (
              <span key={`gap-${i}`} className="px-1 text-sm text-muted">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                onClick={() => onChange(p)}
                aria-current={p === page ? "page" : undefined}
                className={`tabular hidden h-9 min-w-9 rounded-lg px-2 text-sm font-medium sm:inline-flex sm:items-center sm:justify-center ${
                  p === page ? "bg-primary text-primary-foreground" : "text-muted hover:bg-surface-muted hover:text-foreground"
                }`}
              >
                {p}
              </button>
            )
          )}
          <span className="tabular px-2 text-sm text-muted sm:hidden">
            {page} / {totalPages}
          </span>
          <button
            type="button"
            className="btn-icon"
            onClick={() => onChange(page + 1)}
            disabled={page >= totalPages}
            aria-label="Next page"
          >
            <ChevronRight className="size-4" />
          </button>
        </nav>
      )}
    </div>
  );
}
