const KNOWN_PARTS = 3; // "/api/import-jobs" is enough to know the screen when no route answered

/** "GET /api/import-jobs/:id": the route's own pattern, so that job numbers and names never reach the log. */
export function routeOf(req) {
  const pattern = typeof req.route?.path === 'string' ? req.route.path : '';
  if (pattern && req.baseUrl) return `${req.method} ${req.baseUrl}${pattern === '/' ? '' : pattern}`;
  if (pattern.startsWith('/api')) return `${req.method} ${pattern}`;
  const start = req.originalUrl.split('?')[0].split('/').slice(0, KNOWN_PARTS).join('/');
  return `${req.method} ${start}/...`;
}
