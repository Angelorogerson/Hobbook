import crypto from 'node:crypto';

/**
 * One JSON line per request. Logs the route pattern ("/api/groups/:key"), never the
 * real address: ids, invite codes and tokens stay out, as do email and IP address.
 * `hops` is the number of X-Forwarded-For entries, to check the TRUST_PROXY setting.
 */
export function requestLog(req, res, next) {
  req.id = crypto.randomUUID();
  res.setHeader('X-Request-Id', req.id);
  if (process.env.NODE_ENV === 'test' || req.path === '/health') return next();

  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const line = {
      time: new Date().toISOString(),
      level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
      id: req.id,
      method: req.method,
      route: req.route ? `${req.baseUrl}${req.route.path}` : '(no route)',
      status: res.statusCode,
      ms: Math.round(Number(process.hrtime.bigint() - start) / 1e6),
      hops: (req.get('x-forwarded-for') || '').split(',').filter(Boolean).length,
    };
    console.log(JSON.stringify(line));
  });
  return next();
}
