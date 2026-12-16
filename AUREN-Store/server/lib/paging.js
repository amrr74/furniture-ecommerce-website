/**
 * =========================================================
 * server/lib/paging.js
 * Helper صغير للبحث والصفحات في لوحة الأدمن.
 * =========================================================
 */
export function paginate(list, { page = 1, pageSize = 10 } = {}) {
  const size = Math.min(1000, Math.max(1, Number(pageSize) || 10));
  const pages = Math.max(1, Math.ceil(list.length / size));
  const current = Math.min(Math.max(1, Number(page) || 1), pages);
  return {
    items: list.slice((current - 1) * size, current * size),
    total: list.length,
    page: current,
    pageSize: size
  };
}

export const matches = (value, query) =>
  String(value ?? "")
    .toLowerCase()
    .includes(String(query).trim().toLowerCase());
