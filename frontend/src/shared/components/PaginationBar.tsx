interface PaginationBarProps {
  page: number;
  totalPages: number;
  totalItems?: number;
  startItem?: number;
  endItem?: number;
  isLoading?: boolean;
  onPageChange: (nextPage: number) => void;
  ariaLabel?: string;
}

export function PaginationBar({
  page,
  totalPages,
  totalItems,
  startItem,
  endItem,
  isLoading = false,
  onPageChange,
  ariaLabel = "Pagination",
}: PaginationBarProps) {
  if (totalItems === 0) return null;

  return (
    <nav className="pagination-bar" aria-label={ariaLabel}>
      <span className="pagination-info">
        {typeof totalItems === "number" && typeof startItem === "number" && typeof endItem === "number"
          ? `Showing ${startItem}–${endItem} of ${totalItems} · Page ${page} of ${totalPages}`
          : `Page ${page} of ${totalPages}`}
      </span>
      <div className="pagination-controls">
        <button
          type="button"
          className="pagination-btn"
          disabled={page <= 1 || isLoading}
          onClick={() => onPageChange(Math.max(1, page - 1))}
        >
          ← Previous
        </button>
        <button
          type="button"
          className="pagination-btn"
          disabled={page >= totalPages || isLoading}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
        >
          Next →
        </button>
      </div>
    </nav>
  );
}
