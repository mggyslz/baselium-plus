export interface PaginatedSlice<T> {
  pageItems: T[];
  page: number;
  totalPages: number;
  totalItems: number;
  startItem: number;
  endItem: number;
}

export function paginateItems<T>(
  items: readonly T[],
  currentPage: number,
  pageSize: number
): PaginatedSlice<T> {
  const totalItems = items.length;
  const safeSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safePage - 1) * safeSize;
  return {
    pageItems: items.slice(startIndex, startIndex + safeSize),
    page: safePage,
    totalPages,
    totalItems,
    startItem: totalItems === 0 ? 0 : startIndex + 1,
    endItem: Math.min(startIndex + safeSize, totalItems),
  };
}
