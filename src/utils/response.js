/**
 * Success envelope helpers.
 * Every successful API response has the shape:
 *   { success: true, data: ..., meta?: { page, limit, total, totalPages } }
 */
export function sendSuccess(res, data, { status = 200, meta } = {}) {
  const body = { success: true, data };
  if (meta) body.meta = meta;
  return res.status(status).json(body);
}

export function buildPaginationMeta({ page, limit, total }) {
  return { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}
